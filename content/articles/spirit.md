---
id: "wiki:spirit"
slug: "spirit"
title: "Spirit"
category: "mechanics"
summary: "Overview of the Spirit resource in Path of Exile 2, used to reserve persistent skills, minions, and meta triggers."
tags:
  - "mechanics"
  - "resource"
  - "spirit"
relatedIds: []
---

# Spirit

**Spirit** is a dedicated character resource in Path of Exile 2 separate from Mana.
Persistent buffs, auras, permanent minions, and meta-trigger skills reserve a flat
amount of Spirit rather than a percentage of Mana, leaving Mana primarily for active
casts and attacks.

## How Tools Model Spirit

In FreePoE's compiled dataset:

- Granted effects expose `spiritReservationFlat` per gem level in `granted_effects.json`
  and the `granted_effects` SQLite table.
- Spirit modifiers on items (such as Sceptres, Body Armours, and Amulets) and passive
  tree nodes reference first-class stat IDs in `stats` and `modifiers`.

*This article is original FreePoE community documentation dedicated under CC0 1.0.*
