# Five-minute catch-up and table presentation

**Roadmap** — Day 23, 30 November 2026

**Classification** — shared

Open **The Story So Far** and choose **Five-minute catch-up**. The campaign brief in **Session Chronicles** also links straight to this view. It includes the cumulative recap, the latest session summary with up to three closing events, the last recorded location and up to three active party quests. Higher-priority quests appear first, with the most recently updated first at equal priority. The chapter, atlas and Quest Log are linked from the recap.

**Previously on…** presents the same material one card at a time. Use the buttons or the left and right arrows while focus is inside the presentation. Full screen is available in browsers that support it. A campaign with limited or empty history displays the available material and can still open the full chronicle.

Both views derive from canonical campaign, session and quest records. The views share the campaign’s spoiler gate and locale settings. The quest panel includes only party-scope, party-audience quests with an active latest entry. It does not read character profiles, notebooks, table jokes or owner/GM quest text.

For [#158](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/158), each personal Quest Log remembers the last filter and a selected party-visible quest on this browser. Preferences are separate by campaign and character profile. Restoring a selection checks that it is still visible under the saved filter and that its audience still includes the party. Owner-only and GM-only quest IDs and text are excluded from the preference record.

Later Game Night and printable recaps can reuse this selection of active quests. Keep rumours and paused threads identifiable in the full Quest Log. A presentation should continue to point back to the chapter and current objectives rather than becoming a separate editorial source.

The 30 November review exercised the demo, Phandelver and Curse of Strahd in Chrome. It checked linked sources, locale preservation, arrow-key navigation and personal quest restoration. Headless Chrome exercised the full-screen fallback. The source tests cover quest priority, empty lists and the public audience filter.

The Game Night brief in **Session Chronicles** shows the last recorded date,
location and party roster. It highlights the character selected on this device.
Two compact objective lists link to the party and personal Quest Logs when
there are public active quests to show.

## Offline objectives and printing

Open **Offline Kit** to see up to three active party objectives. **Save for
offline** includes these objectives in the saved kit. **Print objectives** opens
a print view for that list. When online, each objective opens its specific
Quest Log entry. Personal and GM-only quest content stays outside the saved
kit and print view.

## Table mode and session packet

In **Session Chronicles**, select **Print session packet** in the briefing to
print the campaign, latest session, location, recent key events, roster and
current party objectives. The browser print dialog can also save a PDF. When
opened online, links take you to the source chapter, atlas, profiles or quest.
Personal preferences and owner-only or GM-only records stay outside the packet.

Select **Table mode** for a compact briefing with the story archive temporarily
hidden. The session, quest, location and character links are still available.
Select **Keep screen on** if you want to request a wake lock. The browser can
release it when the tab is hidden or the device needs to save power. Use the same
control to request it again, or use your device display settings where the API
is unavailable. Closing Table mode or leaving the page releases the request.
[W3C Screen Wake Lock API working draft](https://www.w3.org/TR/2026/WD-screen-wake-lock-20261124/).
