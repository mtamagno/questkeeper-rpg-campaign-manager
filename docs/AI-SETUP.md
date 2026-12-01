# AI setup and session-draft workflow

> Character imports never infer pronouns from a portrait, name, voice or
> sex/gender. QuestKeeper copies them into the editable review only when the
> selected source states them explicitly; otherwise the field stays empty.

> Looking for remote provider support? Read the maintained
> [AI provider capability, privacy and adapter matrix](AI-PROVIDER-MATRIX.md).
> It records which roles are supported, model-dependent or deliberately hidden
> and is revalidated during the monthly ecosystem review.

QuestKeeper can remain completely manual, use models on the same computer, or
connect to explicitly chosen OpenAI, xAI/Grok and Google Gemini API accounts.
AI is optional in every campaign and generated material is never published
automatically.

## Open the interactive installer

Launch `setup.bat` on Windows, `setup.command` on macOS or `./setup.sh` on
Linux. On first launch, Campaign Manager opens **AI setup** automatically. It
is not a one-time wizard: **AI setup** remains in the sidebar as the permanent
provider and model library, so API keys, local endpoints and models can be
added or changed later.

Use the **Interface** selector in the Manager sidebar to switch instantly
between English and Italian. The choice is saved in the browser and is applied
to the guided steps, provider explanations, sheet import and publishing
controls. It does not change the languages of the campaign being edited.

The installer reports the detected processor, logical CPU cores, RAM and—when
the operating system exposes it—graphics memory. It then recommends a prose
model and explains whether local image generation looks practical. A
recommendation is not an automatic installation: the Game Master chooses the
provider and model, accepts any applicable model license and starts each
download.

Each provider has an editable model catalog. Remote entries use
`model-id | capability,capability`; this keeps unsupported models out of the
wrong task. Choose **Discover installed** for Ollama or ComfyUI, or **Discover
models** for a configured remote account. Newly discovered remote IDs have no
assumed capabilities until the GM reviews them. The defaults selected here are
conveniences, not locked choices.

## Prose choices

### Manual

Choose **Off**. Session fields remain ordinary editable forms.

### Local with Ollama

1. Install [Ollama](https://ollama.com/download) and leave its local service
   running.
2. Choose **Local · Ollama**.
3. Select one of the models recommended for the detected RAM and CPU.
4. Choose **Download selected model**. The Manager calls Ollama's local pull
   API and shows progress in its log.
5. Choose **Test prose provider**, then save the setup.

The default local URL is `http://127.0.0.1:11434`. QuestKeeper uses Ollama's
[structured outputs](https://docs.ollama.com/capabilities/structured-outputs)
so a recap arrives as predictable session fields instead of an unstructured
block of text.

### Remote with OpenAI, xAI/Grok or Gemini

Add a provider key, review its API/privacy/pricing links and test the account.
OpenAI and xAI use the compatible adapter documented by each provider; Gemini
uses its native API. Keys are written only to
the protected QuestKeeper configuration root, which is outside Git, and are never
returned to the browser after saving. Leave the key field blank to retain it,
or tick **Remove the saved key** to delete it explicitly.

Remote processing has two consent gates: choosing the provider during setup
and confirming each processing task in the session editor. QuestKeeper does
not silently fall back from a failed local provider to a remote one. API usage
may incur provider charges.

## Image choices

### Manual

Choose **Off** and upload licensed or original art through the normal forms.

### Local with ComfyUI

1. Install and start [ComfyUI](https://docs.comfy.org/installation/desktop).
2. Choose **Local · ComfyUI** and enter its installation folder. The folder
   must contain `models/checkpoints`.
3. Review the selected checkpoint's linked license and tick the acceptance
   box.
4. Choose **Download checkpoint**. QuestKeeper writes the model directly to
   ComfyUI's checkpoint folder and reports download progress.
5. Restart ComfyUI if needed, then choose **Test image provider**.

The bundled workflow targets SDXL Turbo through standard ComfyUI nodes. The
checkpoint is large and local image generation depends heavily on GPU memory;
the installer therefore recommends remote or manual images on unsuitable
hardware instead of pretending CPU and RAM are the only constraints.

### Remote images

Models tagged with `image-generation` can be selected from OpenAI, xAI/Grok or
Gemini. Text-only models never appear as renderers. The image provider can
differ from the prose, extraction and prompt-planning providers, and each task
still requires explicit remote consent.

## Independent model roles

AI setup stores four independent defaults:

1. prose and structured session drafts;
2. character/NPC extraction with vision;
3. image-prompt planning;
4. image rendering.

The Manager filters each selector using explicit model capabilities. A failed
request never falls back to another model, provider or privacy destination.

## Turn notes into a chapter

1. Open a campaign and choose **Sessions**.
2. Add or edit a session.
3. Paste typed notes or a reviewed Discord Scribe transcript into **Raw notes**.
4. Choose the model that will write the prose. For an illustrated draft, also
   choose the text model that will plan the visual prompts and the image model
   that will render them. These three choices are independent for every run.
5. Choose **Process notes** or **Process notes with images**.
6. Review the populated title, location, summary, chronicle, cumulative recap
   and key events. Expand optional archive suggestions to inspect their source
   evidence.
7. For each generated illustration, review its caption and accessibility text,
   then select the exact chronicle scene after which it should appear. If the
   prose changes, QuestKeeper revalidates the placement before saving.
8. Edit anything that is incomplete, interpretive or wrong, then choose
   **Save**.

Raw notes are working material and are not copied into the public session JSON.
Profile, location and relationship suggestions are not applied automatically.
For relationship suggestions, the selected prose model receives the existing
relationship records and must keep exactly one type per pair. Feelings are a
separate directional list: each evidenced person may have any number of feelings,
and every proposed feeling must include a label, a 1-5 intensity and a reason
grounded in the uploaded notes. Conflicting feelings are valid; invented symmetry
is not. The Game Master reviews these suggestions before editing the relationship
record.
The same workflow can suggest NPC-to-NPC bonds. Those suggestions must label the
party's knowledge as observed, reported or inferred and cite its basis; an AI
must never expose or invent a private GM relationship as if the characters knew
it.
Generated images are stored in the campaign only when requested. Prompt
planning happens separately from prose writing, image positions are clamped to
real `<hr>`-separated scenes, and the resulting structured image entries are
rendered inside the prose instead of collected in an unrelated gallery. The
Game Master remains responsible for licenses, continuity, accessibility text
and publication.

### Planned Quest Log proposals

Critical epic
[#154](https://github.com/mtamagno/questkeeper-rpg-campaign-manager/issues/154)
adds party and personal Quest Logs. Quest generation is **not available yet**;
issue #159 owns the provider prompt and schema change.

When it lands, every local or remote prose model will receive the same
validated proposal contract. It may propose creating a quest or appending,
linking or closing one only when the notes contain a short supporting excerpt.
It must reuse supplied campaign IDs, return uncertainty as a review note and
must not infer ownership, private goals, completion, failure, translations or
rewards. Proposals remain unsaved review cards until the GM accepts them through
the same validation path used by manual Quest Log authoring. The complete
contract is in [Party and personal Quest Logs](QUEST-TRACKER.md).

## Import player characters and NPCs

Manual entry remains available, but it is no longer required for every field.
Open **Characters** or **NPCs**, add an entry and use the AI import panel at the
top of the form.

- Add up to four PNG, JPEG or WebP photos/screenshots of a character sheet. The
  selected text model must support vision.
- Or paste an HTTPS URL for a public/shared Roll20 print view or another public
  sheet page. URL import requires a remote model with web access.
- Authenticated Roll20 pages are not silently scraped and browser sessions are
  never handed to a model. Take screenshots of a private sheet instead.
- Choose the extraction model and language for this import. Remote sources
  require the same explicit consent used by session processing.

QuestKeeper fills identity, ancestry, class, background, profile prose, core
statistics, abilities, proficiencies, languages, equipment and features when
the source contains them. Missing or ambiguous facts stay empty or are listed
as review notes. The normal form remains open afterward: nothing enters the
campaign until the Game Master reviews and saves it.

## Create an optional character notebook

Open a character, enable **Personal notebook**, and write two separate inputs:

1. the **notebook subject**, which limits the memories and events the draft may
   use;
2. **character-specific art direction**, which defines medium, palette,
   handwriting, recurring symbols and how this character's mood changes the
   page.

Choose an `imagePrompt` model to plan two 2:3 covers and one to four complete
3:2 spreads, then choose an `image` model to render them. These may be different
local or remote providers. The planner receives only the character's public
profile plus the brief you enter; protected profile fields are not added
automatically. A brief can itself contain secrets, so remote consent applies to
the complete text you type.

Generated assets are stored in the selected campaign's character-image folder
and returned to the still-open form as a draft. Review visible writing,
chronology, character voice, art continuity, alt text and accidental spoilers.
Nothing becomes character data until the Game Master chooses **Save**.

## Propose letters, handouts and keepsakes

Manual keepsake authoring is available in the character editor. Automatic AI
proposal is not enabled yet. When a local or remote session workflow adds it,
the model must return the exact editable contract in
[Character keepsakes](CHARACTER-KEEPSAKES.md): kind, localized title and
description, approved image plus alt text, stable published source and optional
session/date.

The model may propose an item only when supplied notes or approved media name
both the object and its evidence. It must not infer private possessions from
inventory, link protected notebook pages, invent missing dates or publish the
proposal. Manual and AI-assisted paths must share the same validation and Game
Master review step.

## Security and privacy boundaries

- Campaign Manager binds to localhost and accepts local-provider URLs only on
  `localhost`, `127.0.0.1` or `::1`.
- API keys and setup choices live under the protected configuration
  directory. Never copy that file into an issue or commit.
- Click **Process notes** or **Process notes with images**. When the job uses a
  remote model, review the provider, model and outgoing context for each remote
  stage. Confirm the preview and run the same action again. A change to notes,
  model, language or context requires a fresh confirmation. Local-only jobs
  proceed directly.
- Model output is untrusted draft material. Verify names, chronology, speaker
  attribution, rules claims and player choices before saving.
- Use only models, inputs and generated assets whose licenses permit your use.

## Quest suggestions from session notes

The session draft can include **Quest proposals** for the public party
Quest Log. This review identifies the proposed operation, current objective,
related IDs and a verbatim excerpt from the notes. The same validation applies
to local and selected remote text models. Remote prose previews show the text and context used for the selected prose
model. Illustration previews mark later generated values as placeholders and
identify when generated scene prompts go to a remote renderer. Approved quest
changes are currently entered manually in the Quest Log.

The proposal context includes only open party-visible party quests. Unknown
quest IDs, unknown reference IDs, duplicate suggestions and excerpts absent from
the source notes are filtered out. See [the Quest Log contract](QUEST-TRACKER.md)
for the remaining acceptance and save work in #159.
