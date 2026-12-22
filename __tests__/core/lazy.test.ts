import { when } from "mobx"
import { getRoot, getSnapshot, isStateTreeNode, types } from "../../src"
import { expect, test } from "bun:test"

interface IRootModel {
    shouldLoad: boolean
}

test("it should load the correct type", async () => {
    const LazyModel = types
        .model("LazyModel", {
            width: types.number,
            height: types.number
        })
        .views(self => ({
            get area() {
                return self.height * self.width
            }
        }))

    const Root = types
        .model("Root", {
            shouldLoad: types.optional(types.boolean, false),
            lazyModel: types.lazy<typeof LazyModel, IRootModel>("lazy", {
                loadType: () => Promise.resolve(LazyModel),
                shouldLoadPredicate: parent => parent.shouldLoad == true
            })
        })
        .actions(self => ({
            load: () => {
                self.shouldLoad = true
            }
        }))

    const store = Root.create({
        lazyModel: {
            width: 3,
            height: 2
        }
    })

    expect(store.lazyModel.width).toBe(3)
    expect(store.lazyModel.height).toBe(2)
    expect(store.lazyModel.area).toBeUndefined()
    store.load()

    await when(() => store.lazyModel && store.lazyModel.area !== undefined, { timeout: 2000 })
    await expect(store.lazyModel.area).toBe(6)
})

test("maintains the tree structure when loaded", async () => {
    const LazyModel = types
        .model("LazyModel", {
            width: types.number,
            height: types.number
        })
        .views(self => ({
            get area() {
                const root = getRoot<{ rootValue: number }>(self)
                return self.height * self.width * root.rootValue
            }
        }))

    const Root = types
        .model("Root", {
            shouldLoad: types.optional(types.boolean, false),
            lazyModel: types.lazy<typeof LazyModel, IRootModel>("lazy", {
                loadType: () => Promise.resolve(LazyModel),
                shouldLoadPredicate: parent => parent.shouldLoad == true
            })
        })
        .views(() => ({
            get rootValue() {
                return 5
            }
        }))
        .actions(self => ({
            load: () => {
                self.shouldLoad = true
            }
        }))

    const store = Root.create({
        lazyModel: {
            width: 3,
            height: 2
        }
    })

    expect(store.lazyModel.width).toBe(3)
    expect(store.lazyModel.height).toBe(2)
    expect(store.rootValue).toEqual(5)
    expect(store.lazyModel.area).toBeUndefined()
    store.load()
    const promise = new Promise<number>((resolve, reject) => {
        when(
            () => store.lazyModel && store.lazyModel.area !== undefined,
            () => resolve(store.lazyModel.area)
        )

        setTimeout(reject, 2000)
    })

    await expect(promise).resolves.toBe(30)
})

test("the documented report example exposes views once the type loads", async () => {
    let loadCount = 0
    const Report = types.model({ title: types.string, count: types.number }).views(self => ({
        get summary() {
            return `${self.title}: ${self.count}`
        }
    }))

    const Store = types
        .model({
            reportVisible: false,
            report: types.lazy<typeof Report, { reportVisible: boolean }>("report", {
                loadType: () => {
                    loadCount++
                    return Promise.resolve(Report)
                },
                shouldLoadPredicate: parent => parent.reportVisible
            })
        })
        .actions(self => ({
            openReport() {
                self.reportVisible = true
            }
        }))

    const store = Store.create({ report: { title: "Orders", count: 3 } })
    expect(store.report.title).toBe("Orders")
    expect(isStateTreeNode(store.report)).toBe(false)
    expect(loadCount).toBe(0)

    store.openReport()
    await when(() => isStateTreeNode(store.report), { timeout: 2000 })
    expect(store.report.summary).toBe("Orders: 3")
    expect(loadCount).toBe(1)
    expect(getSnapshot(store).report).toEqual({ title: "Orders", count: 3 })
})
