# Import a portable Markdown vault

Run `node tools/campaign-manager/markdown-import.mjs FOLDER config.json NEW-stage.json` then follow [review, apply and undo](IMPORT-LIBRARY.md). A minimal config has a stable sourceIdentity string. Optional folders, tags and templates objects map exact names to supported stage kinds, for example `{"sourceIdentity":"home-table","folders":{"People":"npc"},"tags":{"scene":"location"}}`. Template, tag and longest matching folder rules are applied in that order. Unmapped notes stay notes.

YAML fields are preserved, including unknown metadata. Use an explicit front-matter id when notes may move. Other IDs follow the file path. Relative Markdown links, wiki links, aliases and relative attachments become record links. Headings remain in the original prose. Bare wiki names must resolve uniquely. Unresolved links and case collisions appear in preview. Resolve them or acknowledge field omissions. Keep rich text, plugins and queries inert. Hidden settings, symlinks and plugin folders are skipped. Supported attachment extensions include PNG, JPEG, WebP, GIF, MP3, OGG and PDF up to 8 MiB each. Import a curated folder. Raw data and media have unknown redistribution rights by default.

[Obsidian link formats](https://obsidian.md/help/links)
