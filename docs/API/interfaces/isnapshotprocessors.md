---
id: "isnapshotprocessors"
title: "ISnapshotProcessors"
sidebar_label: "ISnapshotProcessors"
---

[mobx-state-tree - v9.0.4](../index.md) › [ISnapshotProcessors](isnapshotprocessors.md)

Snapshot processors.

## Type parameters

▪ **IT**: *[IAnyType](ianytype.md)*

▪ **CustomC**

▪ **CustomS**

## Hierarchy

* **ISnapshotProcessors**

## Index

### Methods

* [postProcessor](isnapshotprocessors.md#optional-postprocessor)
* [preProcessor](isnapshotprocessors.md#optional-preprocessor)

## Methods

### `Optional` postProcessor

▸ **postProcessor**(`snapshot`: IT["SnapshotType"], `node`: [Instance](../index.md#instance)‹IT›): *_CustomOrOther‹CustomS, IT["SnapshotType"]›*

*Defined in [src/types/utility-types/snapshotProcessor.ts:223](https://github.com/mobxjs/mobx-state-tree/blob/e402b3b1/src/types/utility-types/snapshotProcessor.ts#L223)*

Function that transforms an output snapshot.

**Parameters:**

Name | Type | Description |
------ | ------ | ------ |
`snapshot` | IT["SnapshotType"] |   |
`node` | [Instance](../index.md#instance)‹IT› | - |

**Returns:** *_CustomOrOther‹CustomS, IT["SnapshotType"]›*

___

### `Optional` preProcessor

▸ **preProcessor**(`snapshot`: _CustomOrOther‹CustomC, IT["CreationType"]›): *IT["CreationType"]*

*Defined in [src/types/utility-types/snapshotProcessor.ts:217](https://github.com/mobxjs/mobx-state-tree/blob/e402b3b1/src/types/utility-types/snapshotProcessor.ts#L217)*

Function that transforms an input snapshot.

**Parameters:**

Name | Type |
------ | ------ |
`snapshot` | _CustomOrOther‹CustomC, IT["CreationType"]› |

**Returns:** *IT["CreationType"]*
