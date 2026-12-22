// https://github.com/mobxjs/mobx-state-tree/issues/1396
import { describe, expect, test } from "bun:test"
import {
    addDisposer,
    applyPatch,
    destroy,
    getSnapshot,
    IAnyModelType,
    onSnapshot,
    types
} from "../../src/index"

describe("1396 - instances that are attached inside a snapshot", () => {
    const Product = types.model("Product", { id: types.identifier, price: 0 }).actions(self => ({
        setPrice(price: number) {
            self.price = price
        }
    }))

    test("patching an instance from an optional default updates the root snapshot", () => {
        const Cart = types.model("Cart", { products: types.array(Product) })
        const Store = types.model("Store", {
            cart: types.optional(Cart, () =>
                Cart.create({ products: [Product.create({ id: "a", price: 1 })] })
            )
        })
        const store = Store.create()
        expect(getSnapshot(store)).toEqual({ cart: { products: [{ id: "a", price: 1 }] } })

        applyPatch(store, { op: "replace", path: "/cart/products/0/price", value: 2 })

        expect(getSnapshot(store)).toEqual({ cart: { products: [{ id: "a", price: 2 }] } })
    })

    const containers: [string, IAnyModelType, (product: any) => any][] = [
        ["array", types.model({ in: types.array(Product) }), p => ({ in: [p] })],
        ["map", types.model({ in: types.map(Product) }), p => ({ in: { a: p } })],
        ["model", types.model({ in: types.model({ p: Product }) }), p => ({ in: { p } })],
        [
            "nested model",
            types.model({ in: types.model({ deep: types.model({ list: types.array(Product) }) }) }),
            p => ({ in: { deep: { list: [p] } } })
        ],
        [
            "snapshotProcessor",
            types.model({
                in: types.snapshotProcessor(types.model({ list: types.array(Product) }), {
                    postProcessor: snapshot => ({ ...snapshot, processed: true })
                })
            }),
            p => ({ in: { list: [p] } })
        ]
    ]

    test.each(containers)("changes are seen by the snapshot of the root (%s)", (_, Store, wrap) => {
        const product = Product.create({ id: "a", price: 1 })
        const store = Store.create(wrap(product))
        const before = getSnapshot(store)
        const snapshots: any[] = []
        onSnapshot(store, snapshot => snapshots.push(snapshot))

        product.setPrice(2)

        expect(snapshots).toHaveLength(1)
        expect(getSnapshot(store)).toBe(snapshots[0])
        expect(JSON.stringify(snapshots[0])).toBe(
            JSON.stringify(before).replace('"price":1', '"price":2')
        )
    })

    test("changes are seen when the instance is added to an existing tree", () => {
        const Cart = types.model("Cart", { products: types.array(Product) })
        const Store = types.model("Store", { carts: types.array(Cart) }).actions(self => ({
            addCart(cart: any) {
                self.carts.push(cart)
            }
        }))
        const store = Store.create()
        const product = Product.create({ id: "a", price: 1 })
        store.addCart({ products: [product] })
        expect(getSnapshot(store)).toEqual({ carts: [{ products: [{ id: "a", price: 1 }] }] })

        product.setPrice(2)

        expect(getSnapshot(store)).toEqual({ carts: [{ products: [{ id: "a", price: 2 }] }] })
    })

    test("the parents are instantiated once, and everything is cleaned up on destroy", () => {
        const events: string[] = []
        const log = (name: string) => (self: any) => ({
            afterCreate() {
                events.push(`${name} afterCreate`)
                addDisposer(self, () => events.push(`${name} disposer`))
            },
            beforeDestroy() {
                events.push(`${name} beforeDestroy`)
            }
        })
        const Item = types.model("Item", { id: types.identifier }).actions(log("item"))
        const Box = types.model("Box", { items: types.array(Item) }).actions(log("box"))
        const Store = types.model("Store", { box: Box, lazyBox: Box }).actions(log("store"))

        const store = Store.create({
            box: { items: [Item.create({ id: "a" })] },
            // contains no instances, so this one is still created on first access
            lazyBox: { items: [{ id: "b" }] }
        })
        expect(events).toEqual(["item afterCreate", "box afterCreate", "store afterCreate"])

        expect(store.box.items).toHaveLength(1)
        expect(events).toHaveLength(3)

        events.length = 0
        destroy(store)
        expect(events).toEqual([
            "item beforeDestroy",
            "item disposer",
            "box beforeDestroy",
            "box disposer",
            "store beforeDestroy",
            "store disposer"
        ])
    })

    test("hooks are fired once if the instance is reached through a reference during creation", () => {
        const events: string[] = []
        const log = (name: string) => () => ({
            afterCreate() {
                events.push(`${name} afterCreate`)
            },
            afterAttach() {
                events.push(`${name} afterAttach`)
            }
        })
        const Inner = types.model({ products: types.array(Product) }).actions(log("inner"))
        const Outer = types.model({ inner: Inner }).actions(log("outer"))
        const Store = types
            .model({ selected: types.reference(Product), outer: Outer })
            .volatile(self => ({ initialPrice: self.selected.price }))

        const store = Store.create({
            selected: "b",
            outer: { inner: { products: [Product.create({ id: "a" }), { id: "b", price: 3 }] } }
        })

        expect(store.initialPrice).toBe(3)
        expect(events).toEqual([
            "inner afterCreate",
            "outer afterCreate",
            "outer afterAttach",
            "inner afterAttach"
        ])
    })
})
