HTTP route `/foundry/action` (space members only) handling analyst writeback against the `edgar` volume, which it mounts as an exclusive writer.

POST a JSON body with `action` and its fields: `watch`, `unwatch`, `tag`, `untag`, `note.add`, `note.delete`, `case.create`, `case.update`, `case.addObject`, `case.removeObject`, `exploration.save`, `exploration.delete`.

Every action appends to the `audit` table, attributed to the caller's `x-3b-authenticated-email` header (`anonymous` if absent). Objects are addressed as `objectType` + `objectId`, matching the ontology keys: company CIK, person CIK, filing accession, institution CIK, case id.
