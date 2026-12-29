import { IMiddlewareEvent, IMiddlewareHandler } from "../internal"

interface RunningAction<T> {
    context: T
    async: boolean
}

export interface IActionTrackingMiddlewareHooks<T> {
    filter?: (call: IMiddlewareEvent) => boolean
    onStart: (call: IMiddlewareEvent) => T
    onResume: (call: IMiddlewareEvent, context: T) => void
    onSuspend: (call: IMiddlewareEvent, context: T) => void
    onSuccess: (call: IMiddlewareEvent, context: T, result: any) => void
    onFail: (call: IMiddlewareEvent, context: T, error: any) => void
}

/**
 * Note: Consider migrating to `createActionTrackingMiddleware2`, it is easier to use.
 *
 * Convenience utility to create action based middleware that supports async processes more easily.
 * All hooks are called for both synchronous and asynchronous actions. Except that either `onSuccess` or `onFail` is called
 *
 * The create middleware tracks the process of an action (assuming it passes the `filter`).
 * `onResume` can return any value, which will be passed as second argument to any other hook. This makes it possible to keep state during a process.
 *
 * See the `atomic` middleware for an example
 *
 * @param hooks
 * @returns
 */
export function createActionTrackingMiddleware<T = any>(
    hooks: IActionTrackingMiddlewareHooks<T>
): IMiddlewareHandler {
    const runningActions = new Map<number, RunningAction<T>>()
    // by flow id, the tracked action the flow runs in
    const runningFlows = new Map<number, { actionId: number; isNested: boolean }>()

    function trackFlow(call: IMiddlewareEvent) {
        // actions that don't pass the filter are not tracked, so look for the closest one that is
        let isNested = false
        let parent = call.parentEvent
        while (parent && !runningActions.has(parent.id)) {
            isNested = isNested || parent.type !== "action"
            parent = parent.parentEvent
        }
        if (parent) {
            runningActions.get(parent.id)!.async = true
            runningFlows.set(call.id, { actionId: parent.id, isNested })
        }
    }

    // stops tracking the action that the flow finishes, if any
    function takeAction(call: IMiddlewareEvent) {
        const flow = runningFlows.get(call.id)
        runningFlows.delete(call.id)
        // a flow started by another flow of the action does not decide when the action is finished
        if (!flow || flow.isNested) return
        const action = runningActions.get(flow.actionId)
        runningActions.delete(flow.actionId)
        return action
    }

    return function actionTrackingMiddleware(
        call: IMiddlewareEvent,
        next: (actionCall: IMiddlewareEvent) => any,
        abort: (value: any) => any
    ) {
        switch (call.type) {
            case "action": {
                if (!hooks.filter || hooks.filter(call) === true) {
                    const context = hooks.onStart(call)
                    hooks.onResume(call, context)
                    const action: RunningAction<T> = { context, async: false }
                    runningActions.set(call.id, action)
                    try {
                        const res = next(call)
                        hooks.onSuspend(call, context)
                        if (!action.async) {
                            runningActions.delete(call.id)
                            hooks.onSuccess(call, context, res)
                        }
                        return res
                    } catch (e) {
                        runningActions.delete(call.id)
                        hooks.onFail(call, context, e)
                        throw e
                    }
                } else {
                    return next(call)
                }
            }
            case "flow_spawn": {
                trackFlow(call)
                return next(call)
            }
            case "flow_resume":
            case "flow_resume_error": {
                const flow = runningFlows.get(call.id)
                const action = flow && runningActions.get(flow.actionId)
                if (!action) return next(call)

                hooks.onResume(call, action.context)
                try {
                    return next(call)
                } finally {
                    hooks.onSuspend(call, action.context)
                }
            }
            case "flow_throw": {
                const action = takeAction(call)
                if (action) hooks.onFail(call, action.context, call.args[0])
                return next(call)
            }
            case "flow_return": {
                const action = takeAction(call)
                if (action) hooks.onSuccess(call, action.context, call.args[0])
                return next(call)
            }
        }
    }
}
