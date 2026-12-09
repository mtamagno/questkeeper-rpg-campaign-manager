# Import selected Foundry documents

Research decision, 9 December 2026. Individual JSON exports from a curated local folder feed the same preview and rollback process as Markdown. One adapter is sufficient for the two generations below. Review actual export metadata and individual assets before accepting an import.

| Foundry generation | Supported portable fields                                                                     | Excluded                                                                   |
| ------------------ | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| 12                 | Journal text and image pages, Actor identity and portrait, Scene background and journal notes | World databases, system mechanics, items, compendia and executable modules |
| 13                 | Same portable subset with source IDs and export-version checks                                | Other document types, newer versions and external assets                   |

Export each document you authored, then list it in a config such as `{"generation":13,"sourceIdentity":"my-world","ownedMedia":["tower.png"],"documents":[{"type":"Scene","file":"tower.json","authored":true}]}`. Document types are JournalEntry, Actor and Scene. Include linked journals. Copy only artwork you have permission to reuse into the folder and approve each relative filename in ownedMedia. Authorship is an operator declaration, not a licence for redistribution. Compendium-origin content is excluded, even when declared authored. Other material stays local with rights marked for review. Review excluded fields and skip restricted rows.

Run `node tools/campaign-manager/foundry-import.mjs FOLDER config.json NEW-stage.json` then follow [preview, apply and undo](IMPORT-LIBRARY.md). A mismatched export version stops staging. Source IDs remain scoped to their world and document kind. Original fixtures exercise both generations and different Actor system shapes. The compatibility claim covers these document fields, not complete system migrations.

[Foundry Actor documentation](https://foundryvtt.com/article/actors/) · [Journal API v12](https://foundryvtt.com/api/v12/classes/client.JournalEntry.html) · [Journal API v13](https://foundryvtt.com/api/v13/classes/foundry.documents.JournalEntry.html)
