// https://github.com/mobxjs/mobx-state-tree/issues/1458
import { describe, expect, test } from "bun:test"
import { destroy, detach, getSnapshot, types } from "../../src/index"

describe("1458 - references and a destroyed old subtree", () => {
    const Item = types.model("Item", { id: types.identifier })
    const Container = types.model("Container", { items: types.array(Item) })

    const createStore = (refType: any) =>
        types
            .model("Store", {
                container: types.maybe(Container),
                ref: refType
            })
            .actions(self => ({
                replaceContainer() {
                    const oldContainer = detach(self.container!)
                    self.container = Container.create({ items: [{ id: "a" }] })
                    return oldContainer
                },
                removeContainer() {
                    return detach(self.container!)
                },
                destroyItem() {
                    destroy(self.container!.items[0])
                }
            }))
            .create({ container: { items: [{ id: "a" }] }, ref: "a" })

    test("destroying a detached subtree does not reset a safeReference to its replacement", () => {
        const store = createStore(types.safeReference(Item))
        expect(store.ref).toBe(store.container!.items[0])

        const oldContainer = store.replaceContainer()
        const newItem = store.container!.items[0]
        expect(store.ref).toBe(newItem)

        destroy(oldContainer)

        expect(getSnapshot(store).ref).toBe("a")
        expect(store.ref).toBe(newItem)

        // the replacement is watched from now on
        store.destroyItem()
        expect(getSnapshot(store).ref).toBe(undefined)
    })

    test("onInvalidated is not called for the old target once it was replaced", () => {
        const causes: string[] = []
        const store = createStore(
            types.reference(Item, {
                onInvalidated(ev) {
                    causes.push(ev.cause)
                }
            })
        )

        destroy(store.replaceContainer())

        expect(causes).toEqual([])
        expect(store.ref).toBe(store.container!.items[0])
    })

    test("destroying a detached subtree without a replacement still invalidates", () => {
        const causes: string[] = []
        const store = createStore(
            types.safeReference(Item, {
                onInvalidated(ev) {
                    causes.push(ev.cause)
                }
            })
        )

        destroy(store.removeContainer())

        expect(causes).toEqual(["destroy"])
        expect(getSnapshot(store).ref).toBe(undefined)
    })
})
