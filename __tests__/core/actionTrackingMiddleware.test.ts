import { expect, test } from "bun:test"
import {
    addMiddleware,
    createActionTrackingMiddleware,
    flow,
    IMiddlewareEvent,
    types
} from "../../src"

const M = types
    .model({ count: 0 })
    .actions(self => ({
        inner: flow(function* () {
            yield Promise.resolve()
            self.count++
            return "inner"
        }),
        failing: flow(function* () {
            yield Promise.resolve()
            throw new Error("oops")
        }),
        settle: flow(function* (promise: Promise<string>) {
            return yield promise
        })
    }))
    .actions(self => ({
        outer: flow(function* () {
            yield self.inner()
            yield Promise.resolve()
            self.count++
            return "outer"
        }),
        outerCatching: flow(function* () {
            try {
                yield self.failing()
            } catch {
                self.count++
            }
            return "caught"
        }),
        sync() {
            return self.inner()
        },
        parallel(...promises: Promise<string>[]) {
            return Promise.allSettled(promises.map(promise => self.settle(promise)))
        }
    }))

function createTracked(filter?: (call: IMiddlewareEvent) => boolean) {
    const model = M.create()
    const events: string[] = []
    addMiddleware(
        model,
        createActionTrackingMiddleware<string>({
            filter,
            onStart(call) {
                events.push(`${call.name} - onStart`)
                return call.name
            },
            onResume(_call, name) {
                events.push(`${name} - onResume`)
            },
            onSuspend(_call, name) {
                events.push(`${name} - onSuspend`)
            },
            onSuccess(_call, name, result) {
                events.push(`${name} - onSuccess (${result})`)
            },
            onFail(_call, name, error) {
                events.push(`${name} - onFail (${error.message})`)
            }
        })
    )
    const outcome = () => events.filter(event => !/onResume|onSuspend/.test(event))
    return { model, events, outcome }
}

const onlyRootActions = (call: IMiddlewareEvent) => !call.parentActionEvent

test("tracks a single flow", async () => {
    const { model, events } = createTracked()

    expect(await model.inner()).toBe("inner")
    expect(events).toEqual([
        "inner - onStart",
        "inner - onResume",
        "inner - onResume",
        "inner - onSuspend",
        "inner - onSuspend",
        "inner - onResume",
        "inner - onSuspend",
        "inner - onSuccess (inner)"
    ])
})

// https://github.com/mobxjs/mobx-state-tree/issues/1271
test("tracks nested flows separately", async () => {
    const { model, outcome } = createTracked()

    expect(await model.outer()).toBe("outer")
    expect(model.count).toBe(2)
    expect(outcome()).toEqual([
        "outer - onStart",
        "inner - onStart",
        "inner - onSuccess (inner)",
        "outer - onSuccess (outer)"
    ])
})

test("a nested flow does not finish the outer action when it is not tracked itself", async () => {
    const { model, outcome } = createTracked(onlyRootActions)

    expect(await model.outer()).toBe("outer")
    expect(outcome()).toEqual(["outer - onStart", "outer - onSuccess (outer)"])
})

test("an outer flow can recover from a failing nested flow", async () => {
    const { model, outcome } = createTracked()

    expect(await model.outerCatching()).toBe("caught")
    expect(outcome()).toEqual([
        "outerCatching - onStart",
        "failing - onStart",
        "failing - onFail (oops)",
        "outerCatching - onSuccess (caught)"
    ])
})

test("a sync action that starts an untracked flow finishes with that flow", async () => {
    const { model, outcome } = createTracked(onlyRootActions)

    expect(await model.sync()).toBe("inner")
    expect(outcome()).toEqual(["sync - onStart", "sync - onSuccess (inner)"])
})

test("onFail gets the event of the flow that failed", async () => {
    const model = M.create()
    const calls: string[] = []
    addMiddleware(
        model,
        createActionTrackingMiddleware({
            filter: onlyRootActions,
            onStart() {},
            onResume() {},
            onSuspend() {},
            onSuccess(call) {
                calls.push(`onSuccess ${call.type}`)
            },
            onFail(call, _context, error) {
                calls.push(`onFail ${call.type} ${call.args[0] === error} (${error.message})`)
            }
        })
    )
    let resolve!: (value: string) => void
    let reject!: (error: Error) => void
    const first = new Promise<string>((_resolve, _reject) => (reject = _reject))
    const second = new Promise<string>(_resolve => (resolve = _resolve))

    const result = model.parallel(first, second)
    reject(new Error("oops"))
    await new Promise(done => setTimeout(done, 5))
    resolve("ok")
    await result

    // the first flow to finish decides, the other one is passed through
    expect(calls).toEqual(["onFail flow_throw true (oops)"])
})

test("flows of actions that don't pass the filter are ignored", async () => {
    const { model, events } = createTracked(() => false)

    expect(await model.outer()).toBe("outer")
    expect(events).toEqual([])
})
