import { types, getSnapshot, applySnapshot } from "../../src"
import { expect, test } from "bun:test"

test("types.Date is a unix milliseconds timestamp in postProcessSnapshot", () => {
    const received: unknown[] = []
    const Model = types
        .model({
            date: types.Date
        })
        .postProcessSnapshot(snapshot => {
            const date: number = snapshot.date
            received.push(date)
            return snapshot
        })

    const model = Model.create({ date: new Date(1640995200000) })
    expect(getSnapshot(model).date).toBe(1640995200000)

    applySnapshot(model, { date: 1701369873059 })
    expect(getSnapshot(model).date).toBe(1701369873059)

    expect(received).toEqual([1640995200000, 1701369873059])
})

test("types.Date can be turned into a string with a snapshotProcessor", () => {
    const TodoModel = types.model("Todo", {
        done: types.boolean,
        createdAt: types.Date
    })

    const Todo = types.snapshotProcessor(TodoModel, {
        postProcessor(snapshot, node) {
            expect(typeof snapshot.createdAt).toBe("number")
            return {
                ...snapshot,
                createdAt: node.createdAt.toISOString()
            }
        }
    })

    const todo = Todo.create({ done: true, createdAt: new Date(1699504649386) })
    const snapshot = getSnapshot(todo)
    const createdAt: string = snapshot.createdAt
    expect(createdAt).toBe("2023-11-09T04:37:29.386Z")
})
