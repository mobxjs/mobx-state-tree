import {
    getSnapshot,
    applySnapshot,
    applyPatch,
    getPath,
    onPatch,
    unprotect,
    types,
    IJsonPatch
} from "../../src"
import { ObjectNode } from "../../src/internal"
import { expect, spyOn, test } from "bun:test"

test("it should avoid processing patch if is exactly the current one in applySnapshot", () => {
    const Model = types.model({
        a: types.number,
        b: types.string
    })
    const store = Model.create({ a: 1, b: "hello" })
    const snapshot = getSnapshot(store)
    applySnapshot(store, snapshot)
    expect(getSnapshot(store)).toBe(snapshot) // no new snapshot emitted
})
test("it should avoid processing patch if is exactly the current one in reconcile", () => {
    const Model = types.model({
        a: types.number,
        b: types.string
    })
    const RootModel = types.model({
        a: Model
    })
    const store = RootModel.create({ a: { a: 1, b: "hello" } })
    unprotect(store)
    // NOTE: snapshots are not equal after property access anymore,
    // so we test initial and actual ones separately
    const snapshot = getSnapshot(store)
    expect(getSnapshot(store)).toEqual(snapshot)

    store.a = snapshot.a
    // check whether reconciliation works on initial values
    expect(getSnapshot(store)).toEqual(snapshot)

    // access property to initialize observable instance
    expect(getSnapshot(store.a)).toEqual(snapshot.a)

    // check whether initializing instance does not cause snapshot invalidation
    const actualSnapshot = getSnapshot(store)
    expect(actualSnapshot.a).toBe(snapshot.a)
})

test("it should only validate changed array items when applying a parent snapshot", () => {
    class Box {
        constructor(readonly value: string) {}
    }

    let validationCalls = 0

    const CountingBox = types.custom<string, Box>({
        name: "CountingBox",
        fromSnapshot(value) {
            return new Box(value)
        },
        toSnapshot(value) {
            return value.value
        },
        isTargetType(value): value is Box {
            return value instanceof Box
        },
        getValidationMessage(value) {
            validationCalls++
            return typeof value === "string" ? "" : "not a string"
        }
    })

    const Store = types.model({
        items: types.array(CountingBox)
    })

    const store = Store.create({
        items: ["1", "2", "3", "4", "5"]
    })
    const snapshot = getSnapshot(store)

    applySnapshot(store, {
        items: ["1", "2", "10", "4", "5"]
    })

    validationCalls = 0
    applySnapshot(store, snapshot)

    if (process.env.NODE_ENV !== "production") {
        expect(validationCalls).toBe(1)
    }
    expect(getSnapshot(store)).toEqual(snapshot)
})

test("it should not copy all array children for every entry update in a same-length applySnapshot", () => {
    const Item = types.model({
        id: types.identifierNumber,
        value: types.number
    })
    const ProcessedItem = types.snapshotProcessor(Item, {})
    const Store = types.model({
        items: types.array(ProcessedItem)
    })

    const size = 50
    const store = Store.create({
        items: Array.from({ length: size }, (_, index) => ({ id: index + 1, value: index }))
    })
    const nextSnapshot = store.items.map((item, index) => ({
        ...getSnapshot(item),
        value: index + 1
    }))

    const getChildren = spyOn(ObjectNode.prototype, "getChildren")
    let getChildrenCalls = 0
    try {
        applySnapshot(store.items, nextSnapshot)
        getChildrenCalls = getChildren.mock.calls.length
    } finally {
        getChildren.mockRestore()
    }

    // applySnapshot reads the children once up front. Updating each entry must not
    // read and copy the whole child array again, which made this O(changes * length).
    expect(getChildrenCalls).toBe(1)
    expect(store.items.map(item => item.value)).toEqual(
        Array.from({ length: size }, (_, index) => index + 1)
    )
})

test("it should not copy all array children for pushes, pops, and splices near the end", () => {
    const Item = types.model({
        id: types.identifier,
        value: types.number
    })
    const Store = types.model({
        items: types.array(Item)
    })

    const size = 50
    const initialItems = Array.from({ length: size }, (_, index) => ({
        id: `i${index}`,
        value: index
    }))
    const store = Store.create({ items: initialItems })
    const mirror = Store.create({ items: initialItems })
    unprotect(store)

    const patches: IJsonPatch[] = []
    onPatch(store, patch => patches.push(patch))
    const getChildren = spyOn(ObjectNode.prototype, "getChildren")
    try {
        store.items.push({ id: "pushed", value: size })
        const popped = store.items.pop()
        expect(popped).toBeDefined()
        expect(getSnapshot(popped!)).toEqual({ id: "pushed", value: size })
        store.items.splice(size - 2, 1, { id: "replacement", value: 100 })
    } finally {
        getChildren.mockRestore()
    }

    expect(getChildren.mock.calls.length).toBe(0)
    expect(store.items.slice(size - 3).map(item => item.id)).toEqual(["i47", "replacement", "i49"])
    store.items.forEach((item, index) => {
        expect(getPath(item)).toBe(`/items/${index}`)
    })
    applyPatch(mirror, patches)
    expect(getSnapshot(mirror)).toEqual(getSnapshot(store))
})
