import {
    types,
    OnReferenceInvalidated,
    Instance,
    ReferenceIdentifier,
    IAnyStateTreeNode,
    unprotect,
    OnReferenceInvalidatedEvent,
    getSnapshot,
    applySnapshot,
    clone,
    destroy,
    flow,
    addMiddleware
} from "../../src"
import { describe, expect, it, test } from "bun:test"

const Todo = types.model({ id: types.identifier })

const createSnapshot = (partialSnapshot: any) => ({
    todos: [{ id: "1" }, { id: "2" }, { id: "3" }, { id: "4" }],
    ...partialSnapshot
})

const createStore = (
    partialSnapshot: any,
    onInvalidated?: OnReferenceInvalidated<Instance<typeof Todo>>,
    customRef = false
) => {
    const refOptions = {
        onInvalidated,
        get(identifier: ReferenceIdentifier, parent: IAnyStateTreeNode | null) {
            return (parent as Instance<typeof Store>).todos.find(t => t.id === identifier)
        },
        set(value: Instance<typeof Todo>): ReferenceIdentifier {
            return value.id
        }
    }

    if (!customRef) {
        // @ts-ignore
        delete refOptions.get
        // @ts-ignore
        delete refOptions.set
    }

    const Store = types.model({
        todos: types.array(Todo),
        onInv: types.maybe(types.reference(Todo, refOptions as any)),
        single: types.safeReference(Todo),
        deep: types.optional(
            types.model({
                single: types.safeReference(Todo)
            }),
            {}
        ),
        arr: types.array(types.safeReference(Todo)),
        map: types.map(types.safeReference(Todo))
    })

    const s = Store.create(createSnapshot(partialSnapshot))
    unprotect(s)
    return s
}

for (const customRef of [false, true]) {
    describe(`onInvalidated - customRef: ${customRef}`, () => {
        test("from snapshot without accessing the referenced node", () => {
            let ev: OnReferenceInvalidatedEvent<Instance<typeof Todo>> | undefined
            let oldRefId!: string
            let calls = 0
            const onInv: OnReferenceInvalidated<Instance<typeof Todo>> = ev1 => {
                calls++
                oldRefId = ev1.invalidTarget!.id
                expect(ev1.invalidId).toBe(oldRefId)
                ev = ev1
                ev1.removeRef()
            }
            const store = createStore({ onInv: "1" }, onInv)

            expect(calls).toBe(0)
            store.todos.splice(0, 1)
            expect(calls).toBe(1)
            expect(ev!.parent).toBe(store)
            expect(oldRefId).toBe("1")
            expect(ev!.removeRef).toBeTruthy()
            expect(ev!.replaceRef).toBeTruthy()
            expect(store.onInv).toBeUndefined()
            expect(getSnapshot(store).onInv).toBeUndefined()

            store.onInv = store.todos[0]
            expect(calls).toBe(1)
            store.todos.splice(0, 1)
            expect(calls).toBe(2)
            expect(ev!.parent).toBe(store)
            expect(oldRefId).toBe("2")
            expect(ev!.removeRef).toBeTruthy()
            expect(ev!.replaceRef).toBeTruthy()
            expect(store.onInv).toBeUndefined()
            expect(getSnapshot(store).onInv).toBeUndefined()
        })

        test("applying snapshot without accesing the referenced node", () => {
            let ev: OnReferenceInvalidatedEvent<Instance<typeof Todo>> | undefined
            let oldRefId!: string
            let calls = 0
            const onInv: OnReferenceInvalidated<Instance<typeof Todo>> = ev1 => {
                calls++
                oldRefId = ev1.invalidTarget!.id
                expect(ev1.invalidId).toBe(oldRefId)
                ev = ev1
                ev1.removeRef()
            }
            const store = createStore({}, onInv)
            expect(calls).toBe(0)
            applySnapshot(store, createSnapshot({ onInv: "1" }))
            expect(calls).toBe(0)
            store.todos.splice(0, 1)
            expect(calls).toBe(1)
            expect(ev!.parent).toBe(store)
            expect(oldRefId).toBe("1")
            expect(ev!.removeRef).toBeTruthy()
            expect(ev!.replaceRef).toBeTruthy()
            expect(store.onInv).toBeUndefined()
            expect(getSnapshot(store).onInv).toBeUndefined()

            store.onInv = store.todos[0]
            expect(calls).toBe(1)
            store.todos.splice(0, 1)
            expect(calls).toBe(2)
            expect(ev!.parent).toBe(store)
            expect(oldRefId).toBe("2")
            expect(ev!.removeRef).toBeTruthy()
            expect(ev!.replaceRef).toBeTruthy()
            expect(store.onInv).toBeUndefined()
            expect(getSnapshot(store).onInv).toBeUndefined()
        })

        test("runtime change", () => {
            let ev: OnReferenceInvalidatedEvent<Instance<typeof Todo>> | undefined
            let oldRefId!: string
            let calls = 0
            const onInv: OnReferenceInvalidated<Instance<typeof Todo>> = ev1 => {
                calls++
                oldRefId = ev1.invalidTarget!.id
                expect(ev1.invalidId).toBe(oldRefId)
                ev = ev1
                ev1.removeRef()
            }
            const store = createStore({}, onInv)

            expect(calls).toBe(0)
            store.onInv = store.todos[1]
            expect(calls).toBe(0)
            store.onInv = store.todos[0]
            expect(calls).toBe(0)
            store.todos.remove(store.todos[0])
            expect(calls).toBe(1)
            expect(ev!.parent).toBe(store)
            expect(oldRefId).toBe("1")
            expect(ev!.removeRef).toBeTruthy()
            expect(ev!.replaceRef).toBeTruthy()
            expect(store.onInv).toBeUndefined()
            expect(getSnapshot(store).onInv).toBeUndefined()

            store.onInv = store.todos[0]
            expect(calls).toBe(1)
            store.todos.remove(store.todos[0])
            expect(calls).toBe(2)
            expect(ev!.parent).toBe(store)
            expect(oldRefId).toBe("2")
            expect(ev!.removeRef).toBeTruthy()
            expect(ev!.replaceRef).toBeTruthy()
            expect(store.onInv).toBeUndefined()
            expect(getSnapshot(store).onInv).toBeUndefined()
        })

        test("replacing ref", () => {
            let ev: OnReferenceInvalidatedEvent<Instance<typeof Todo>> | undefined
            let oldRefId!: string
            let calls = 0
            const onInv: OnReferenceInvalidated<Instance<typeof Todo>> = ev1 => {
                calls++
                oldRefId = ev1.invalidTarget!.id
                expect(ev1.invalidId).toBe(oldRefId)
                ev = ev1
                ev1.replaceRef(store.todos[1])
            }
            const store = createStore({}, onInv)

            expect(calls).toBe(0)
            store.onInv = store.todos[0]
            expect(calls).toBe(0)
            store.todos.remove(store.todos[0])
            expect(calls).toBe(1)
            expect(ev!.parent).toBe(store)
            expect(oldRefId).toBe("1")
            expect(ev!.removeRef).toBeTruthy()
            expect(ev!.replaceRef).toBeTruthy()
            expect(store.onInv!.id).toBe("2")
            expect(getSnapshot(store).onInv).toBe("2")
        })

        test("cloning works", () => {
            let ev: OnReferenceInvalidatedEvent<Instance<typeof Todo>> | undefined
            let oldRefId!: string
            let calls = 0
            const onInv: OnReferenceInvalidated<Instance<typeof Todo>> = ev1 => {
                calls++
                oldRefId = ev1.invalidTarget!.id
                expect(ev1.invalidId).toBe(oldRefId)
                ev = ev1
                ev1.removeRef()
            }
            const store1 = createStore({}, onInv)

            expect(calls).toBe(0)
            store1.onInv = store1.todos[0]
            expect(calls).toBe(0)

            const store = clone(store1)
            unprotect(store)
            expect(calls).toBe(0)
            store.onInv = store.todos[0]
            expect(calls).toBe(0)
            store.todos.remove(store.todos[0])
            expect(calls).toBe(1)
            expect(ev!.parent).toBe(store)
            expect(oldRefId).toBe("1")
            expect(ev!.removeRef).toBeTruthy()
            expect(ev!.replaceRef).toBeTruthy()
            expect(store.onInv).toBeUndefined()
            expect(getSnapshot(store).onInv).toBeUndefined()
            // make sure other ref stil points to the right one
            expect(store1.onInv).toBe(store1.todos[0])
        })
    })
}

describe("safeReference", () => {
    test("model property", () => {
        const store = createStore({})
        expect(store.single).toBeUndefined()
        store.single = store.todos[0]
        expect(store.single).toBe(store.todos[0])
        store.todos.remove(store.todos[0])
        expect(store.single).toBeUndefined()
    })

    test("deep model property", () => {
        const store = createStore({})
        expect(store.deep.single).toBeUndefined()
        store.deep.single = store.todos[0]
        expect(store.deep.single).toBe(store.todos[0])
        store.todos.remove(store.todos[0])
        expect(store.deep.single).toBeUndefined()
    })

    test("array child", () => {
        const store = createStore({})
        expect(store.arr.length).toBe(0)

        store.arr.push(store.todos[0])
        store.arr.push(store.todos[2])
        expect(store.arr.length).toBe(2)
        expect(store.arr[0]!.id).toBe("1")
        expect(store.arr[1]!.id).toBe("3")

        store.todos.splice(0, 1)
        expect(store.arr.length).toBe(1)
        expect(store.arr[0]!.id).toBe("3")
    })

    test("map child", () => {
        const store = createStore({})
        expect(store.map.size).toBe(0)

        store.map.set("a", store.todos[0])
        store.map.set("c", store.todos[2])
        expect(store.map.size).toBe(2)
        expect(store.map.get("a")!.id).toBe("1")
        expect(store.map.get("c")!.id).toBe("3")

        store.todos.splice(0, 1)
        expect(store.map.size).toBe(1)
        expect(store.map.get("c")!.id).toBe("3")
    })

    test("invalid references in a snapshot should be removed", () => {
        const store = createStore({ single: "100", arr: ["100", "1"], map: { a: "100", b: "1" } })
        expect(store.single).toBeUndefined()
        expect(store.arr.length).toBe(1)
        expect(store.arr[0]!.id).toBe("1")
        expect(store.map.size).toBe(1)
        expect(store.map.get("b")!.id).toBe("1")

        // check reassignation still works
        store.single = store.todos[0]
        expect(store.single).toBe(store.todos[0])
        store.todos.remove(store.todos[0])
        expect(store.single).toBeUndefined()
    })

    test("invalid references applied to an existing tree should be removed", () => {
        const events: Array<[string, string | number | BigInt]> = []
        const onInvalidated: OnReferenceInvalidated<Instance<typeof Todo>> = ev => {
            events.push([ev.cause, ev.invalidId])
        }
        const SafeRef = types.safeReference(Todo, { onInvalidated })

        const Store = types.model({
            todos: types.array(Todo),
            single: SafeRef,
            arr: types.array(SafeRef),
            map: types.map(SafeRef)
        })

        const store = Store.create({
            todos: [{ id: "1" }, { id: "2" }],
            single: "1",
            arr: ["1"],
            map: { a: "1" }
        })
        unprotect(store)

        applySnapshot(store, {
            todos: [{ id: "1" }, { id: "2" }],
            single: "100",
            arr: ["100", "2"],
            map: { a: "100", b: "2" }
        })

        expect(events).toEqual([
            ["invalidSnapshotReference", "100"],
            ["invalidSnapshotReference", "100"],
            ["invalidSnapshotReference", "100"]
        ])
        expect(store.single).toBeUndefined()
        expect(store.arr.length).toBe(1)
        expect(store.arr[0]!.id).toBe("2")
        expect(store.map.size).toBe(1)
        expect(store.map.get("b")!.id).toBe("2")
    })

    test("references applied before their target appears later in the same snapshot should stay valid", () => {
        const events: Array<[string, string | number | BigInt]> = []
        const Item = types.model({
            id: types.identifierNumber,
            title: types.string
        })
        const SafeRef = types.safeReference(Item, {
            onInvalidated(ev) {
                events.push([ev.cause, ev.invalidId])
            }
        })
        const Store = types.model({
            selected: SafeRef,
            items: types.array(Item)
        })

        const store = Store.create({
            selected: 1,
            items: [{ id: 1, title: "one" }]
        })

        applySnapshot(store, {
            selected: 2,
            items: [
                { id: 1, title: "one" },
                { id: 2, title: "two" }
            ]
        })

        expect(events).toEqual([])
        expect(store.selected).toBe(store.items[1])
    })

    test("invalid references applied in a resumed flow step should be removed before the flow resolves", async () => {
        const events: Array<[string, string | number | BigInt]> = []
        const Item = types.model({
            id: types.identifier
        })
        const SafeRef = types.safeReference(Item, {
            onInvalidated(ev) {
                events.push([ev.cause, ev.invalidId])
            }
        })
        const Store = types
            .model({
                selected: SafeRef,
                items: types.array(Item)
            })
            .actions(self => ({
                update: flow(function* update() {
                    yield Promise.resolve()
                    applySnapshot(self, {
                        selected: "100",
                        items: [{ id: "1" }]
                    })
                })
            }))

        const store = Store.create({
            selected: "1",
            items: [{ id: "1" }]
        })
        await store.update()

        expect(events).toEqual([["invalidSnapshotReference", "100"]])
        expect(store.selected).toBeUndefined()
    })

    test("invalid references applied in an aborted middleware action should be removed before action returns", () => {
        const events: Array<[string, string | number | BigInt]> = []
        const Item = types.model({
            id: types.identifier
        })
        const SafeRef = types.safeReference(Item, {
            onInvalidated(ev) {
                events.push([ev.cause, ev.invalidId])
            }
        })
        const Store = types
            .model({
                selected: SafeRef,
                items: types.array(Item)
            })
            .actions(() => ({
                first() {},
                second() {}
            }))

        const store = Store.create({
            selected: "1",
            items: [{ id: "1" }]
        })

        const dispose = addMiddleware(store, (call, next, abort) => {
            if (call.name === "first") {
                applySnapshot(store, {
                    selected: "100",
                    items: [{ id: "1" }]
                })
                abort(undefined)
                return
            }
            return next(call)
        })

        store.first()

        expect(events).toEqual([["invalidSnapshotReference", "100"]])
        expect(store.selected).toBeUndefined()

        dispose()
    })

    test("setting it to an invalid id and then accessing it should still result in an error", () => {
        const store = createStore({})
        store.single = "100" as any
        expect(() => {
            const s = store.single
        }).toThrow("Failed to resolve reference")
    })
})

test("#1115 - safe reference doesn't become invalidated when the reference has never been acessed", () => {
    const MyRefModel = types.model("MyRefModel", {
        id: types.identifier
    })

    const SafeRef = types.model("SafeRef", {
        ref: types.safeReference(MyRefModel)
    })

    const RootModel = types
        .model("RootModel", {
            mapOfRef: types.map(MyRefModel),
            arrayOfSafeRef: types.array(SafeRef)
        })
        .actions(self => ({
            deleteSqr(id: string) {
                self.mapOfRef.delete(id)
            }
        }))

    const rootModel = RootModel.create({
        mapOfRef: {
            sqr1: {
                id: "sqr1"
            },
            sqr2: {
                id: "sqr2"
            }
        },
        arrayOfSafeRef: [
            {
                ref: "sqr2"
            },
            {
                ref: "sqr1"
            },
            {
                ref: "sqr2"
            }
        ]
    })

    expect(getSnapshot(rootModel.arrayOfSafeRef)).toEqual([
        {
            ref: "sqr2"
        },
        {
            ref: "sqr1"
        },
        {
            ref: "sqr2"
        }
    ])

    rootModel.deleteSqr("sqr1")
    expect(getSnapshot(rootModel.arrayOfSafeRef)).toEqual([
        {
            ref: "sqr2"
        },
        {
            ref: undefined
        },
        {
            ref: "sqr2"
        }
    ])

    rootModel.deleteSqr("sqr2")
    expect(getSnapshot(rootModel.arrayOfSafeRef)).toEqual([
        {
            ref: undefined
        },
        {
            ref: undefined
        },
        {
            ref: undefined
        }
    ])
})

describe("safeReference with acceptsUndefined: false", () => {
    const MyRefModel = types.model("MyRefModel", {
        id: types.identifier
    })

    const SafeRef = types.safeReference(MyRefModel, { acceptsUndefined: false })

    it("removes invalidates items from map/array", () => {
        const Store = types.model({
            todos: types.array(MyRefModel),
            arr: types.array(SafeRef),
            map: types.map(SafeRef)
        })

        const store = Store.create({
            todos: [{ id: "1" }, { id: "2" }],
            arr: ["1", "2"],
            map: {
                a1: "1",
                a2: "2"
            }
        })
        unprotect(store)

        // just to check TS is happy with this
        const arr: Instance<typeof MyRefModel>[] = store.arr

        store.todos.splice(0, 1)
        expect(store.arr.length).toBe(1)
        expect(store.map.size).toBe(1)
    })

    if (process.env.NODE_ENV !== "production") {
        it("throws when a model property is invalidated", () => {
            const Store = types.model({
                todos: types.array(MyRefModel),
                single: SafeRef
            })

            const store = Store.create({
                todos: [{ id: "1" }, { id: "2" }],
                single: "1"
            })
            unprotect(store)

            expect(() => {
                store.todos.splice(0, 1)
            }).toThrow("value `undefined` is not assignable to type")
        })

        it("does not accept undefined in the array", () => {
            const Store = types.model({
                todos: types.array(MyRefModel),
                arr: types.array(SafeRef)
            })

            expect(() =>
                Store.create({
                    todos: [{ id: "1" }, { id: "2" }],
                    arr: ["1", undefined as any]
                })
            ).toThrow("value `undefined` is not assignable to type")
        })

        it("does not accept undefined in the map", () => {
            const Store = types.model({
                todos: types.array(MyRefModel),
                map: types.map(SafeRef)
            })

            expect(() =>
                Store.create({
                    todos: [{ id: "1" }, { id: "2" }],
                    map: {
                        a1: "1",
                        a2: undefined as any
                    }
                })
            ).toThrow("value `undefined` is not assignable to type")
        })
    }
})

test("#1275 - removing an object from a map should result in the snapshot of references being modified", () => {
    const Item = types.model({
        id: types.identifier
    })

    const Root = types.model({
        items: types.map(Item),
        refs: types.array(types.safeReference(Item))
    })

    const thing = Root.create({
        items: { aa: { id: "a" }, bb: { id: "b" }, cc: { id: "c" } },
        refs: ["a", "b", "c"]
    })
    unprotect(thing)

    destroy(thing.items.get("bb")!)
    expect(getSnapshot(thing.refs)).toEqual(["a", "c"])
})

test("map.put of a snapshot without an optional identifier does not invalidate its references (#1874)", () => {
    const User = types.model("User", { id: types.identifier })
    let nextId = 1
    const invalidated: unknown[] = []
    const Todo = types.model("Todo", {
        id: types.optional(types.identifier, () => `t${nextId++}`),
        assignedUsers: types.array(types.safeReference(User, { acceptsUndefined: false })),
        primaryUser: types.reference(User, {
            onInvalidated(event) {
                invalidated.push(event.invalidId)
            }
        })
    })
    const Store = types.model({ todos: types.map(Todo), users: types.map(User) }).actions(self => ({
        addTodo(snapshot: any) {
            self.todos.put(snapshot)
        }
    }))

    const store = Store.create({ users: { u1: { id: "u1" }, u2: { id: "u2" } } })
    store.addTodo({ assignedUsers: ["u1", "u2"], primaryUser: "u2" })

    expect(invalidated).toEqual([])
    expect(getSnapshot(store.todos)).toEqual({
        t1: { id: "t1", assignedUsers: ["u1", "u2"], primaryUser: "u2" }
    })

    // the references of the stored node are still watched
    unprotect(store)
    destroy(store.users.get("u1")!)
    expect(getSnapshot(store.todos.get("t1")!.assignedUsers)).toEqual(["u2"])
})

test("map.put of a snapshot without an optional identifier runs lifecycle hooks once", () => {
    const events: string[] = []
    const Todo = types
        .model("Todo", { id: types.optional(types.identifier, () => "t1") })
        .actions(() => ({
            afterCreate() {
                events.push("afterCreate")
            },
            afterAttach() {
                events.push("afterAttach")
            },
            beforeDestroy() {
                events.push("beforeDestroy")
            }
        }))
    const Store = types.model({ todos: types.map(Todo) }).actions(self => ({
        addTodo(snapshot: any) {
            self.todos.put(snapshot)
        }
    }))

    const store = Store.create({})
    store.addTodo({})

    expect(events).toEqual(["afterCreate", "afterAttach"])
})
