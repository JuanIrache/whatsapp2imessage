# WhatsApp to iMessage Bridge

**Bring your WhatsApp conversations to iMessage for compatibility.** This personal Mac bridge forwards WhatsApp messages to your iPhone as iMessages and routes your replies back to the right WhatsApp chat. With Tesla's Bluetooth messaging enabled, you can have messages read aloud and dictate replies through the car's existing interface.

## How it works

The Mac links to WhatsApp as a companion device. During driving mode it sends
message summaries or attachments through BlueBubbles and Messages to your
iPhone. A compatible car can then read those iMessages over Bluetooth. Replies
from your authorized iPhone are routed back to the selected WhatsApp chat.

    WhatsApp ↔ Mac bridge ↔ BlueBubbles / Messages ↔ iPhone ↔ car

The car sees the bridge's iMessage conversation, so the bridge includes the
WhatsApp sender or group name in the text. Tesla compatibility depends on
your phone and vehicle settings. This project is independent of Tesla,
WhatsApp, Apple and BlueBubbles.

## ⚠️ Important safety and privacy warning

Use this entirely at your own risk. There are no guarantees of delivery, correct transcription, recipient selection or compatibility. A misunderstood voice command could send an inappropriate comment to your mother-in-law, your boss or an entire family group. Messages and media may contain sensitive information.

Never interact with this system when doing so could distract you from driving. Configure and test it while parked, verify recipients before sending, and follow local laws and your vehicle's safety guidance. Keep the bridge private and disable it whenever you are unsure. WhatsApp access uses the unofficial Baileys companion library. WhatsApp may
change its protocol or restrict your account. BlueBubbles is a third-party
project. Neither integration is guaranteed to work. Avoid using the bridge
for urgent, confidential or safety-critical messages.

This requires extensive access to your computer, messages, and contacts. Make sure to review and understand the code before running it. Use this **at your own risk**. It comes with no guarantees.

## Why use it?

- **Listen and reply through iMessage.** Bring WhatsApp chats and groups into a compatible car's messaging interface.
- **Reply quickly.** Dictate a reply in the car and the bridge sends it back to the WhatsApp chat. When several chats are recent, you can choose the recipient.
- **No per-message SMS fees.** If you already have an iPhone, a Mac you can leave running and internet access, the bridge uses your existing devices and accounts. Electricity and internet still cost money.
- **Choose how media is handled.** Forward supported attachments, send readable notices, transcribe voice memos locally or describe photos with a local vision model. Availability and playback depend on the receiving device.
- **Start conversations.** Ask for common contacts or search by name, then select a recipient. When several chats are recent, the bridge can ask which one you meant.
- **Control when it runs.** Use iPhone Shortcuts with Bluetooth and location events, or simpler on/off commands. Optional driving confirmations make it easier to find the conversation in the car.

## Limitations

- Replies go to the last forwarded conversation by default. When several chats arrive close together, the bridge asks you to choose. Voice recognition can mishear names and letters.
- Starting a conversation or selecting a recipient takes extra steps. Contact lists can be long, names can be missing or duplicated, and the interface can feel clunky in the car.
- Media support varies by format and device. Tesla may read only the text notice. Attachments, voice transcription and image descriptions need extra setup or may be unavailable.
- Your iPhone can show many extra notifications and duplicate-looking messages. Driving confirmations, notices and attachments can each create a message.
- The Mac must stay awake, signed in and online. WhatsApp, Messages and BlueBubbles can disconnect, and messages may be delayed or lost.
- Transcriptions and image descriptions can be wrong. Rate limits and timeouts can also suppress messages. Test while parked and check the actual WhatsApp chat if delivery is uncertain.

## Before you start

- An iPhone with iMessage and Bluetooth messaging enabled for your car.
- A Mac signed into a macOS user account with Messages activated.
- [BlueBubbles Server](https://bluebubbles.app/install/) running on the Mac.
- A separate Apple Account for the bridge in Messages. Keep your normal Apple Account on your iPhone. See the setup below.
- Node.js 20 or newer. Node 22 LTS is a good choice for an Intel Mac running Monterey.
- WhatsApp on your phone. The bridge links as a companion using the unofficial Baileys library.

## Set up the secondary iMessage account

**Use a dedicated Apple Account for Messages on the Mac.** Keep everyday conversations on your usual account. While driving mode is on, ordinary messages from your authorized iPhone to the bridge can be interpreted as WhatsApp replies and sent to the last chat or a selected recipient. Other people’s messages to the bridge are not authorized for replies, but can still expose private information on the Mac. Keep the bridge address private and use it only for bridge commands and replies.

For the clearest experience, create a separate Apple Account with an email address you control and call its contact **Whatsapp** on your iPhone. This gives the bridge a recognizable conversation that you can find or ask Siri to message.

1. Create the secondary Apple Account and verify its email. Keep your usual account signed in on your iPhone.
2. On the Mac, open **Messages → Settings** (or **Preferences**) **→ iMessage**. If necessary, sign out of iMessage there and sign in with the secondary account. You can leave the Mac's overall iCloud account signed in.
3. Enable the secondary email under **You can be reached for messages at**. Select it as the address for starting new conversations if available.
4. On the iPhone, create a contact named **Whatsapp** with that email. Send it an iMessage, then reply from the Mac to confirm both directions work. Check that the conversation uses iMessage.
5. On the Mac, verify the iPhone's sender address in the conversation. Use that address for `IMESSAGE_ADDRESS` below. The bridge uses it to authorize controls and replies.
6. On the iPhone, enable Bluetooth message access for the car and test while parked. Your car may need the bridge's confirmation or a received message before it offers a reply.

The display name comes from your iPhone contact card. The secondary email is the bridge's address; your iPhone's own sender handle goes in `IMESSAGE_ADDRESS`.

## Before granting access

This bridge handles decrypted messages on the Mac. Review the source and
dependencies before installing it. Use a dedicated macOS user and secondary
Messages account where practical. The bridge needs access to the Messages
database through Full Disk Access. Optional Mac contact lookup can require
Contacts Automation permission. These permissions can expose data beyond this
project. BlueBubbles also needs permissions to send messages.

Keep the BlueBubbles password, WhatsApp session, pairing QR and .env private.
Keep BlueBubbles and any local vision server on loopback and do not expose
their ports to the internet. A local vision server may have no authentication;
other processes on the Mac may be able to access it. If you configure a remote
BlueBubbles server, message content and its password travel to that server.
Use a trusted private connection and HTTPS.

The bridge sends messages through WhatsApp and Apple's iMessage service.
Optional local transcription and image processing run on the Mac when using
the documented local tools. Review the configuration of any independently
managed server before sending it private media.

## 1. Install BlueBubbles

BlueBubbles sends iMessages from the Mac. Start by signing into Messages with the secondary account described above, and confirm a manual message reaches your iPhone.

1. On the Mac, open the [BlueBubbles installation guide](https://bluebubbles.app/install/). Follow its **Server Installation** link to the server's GitHub page and download the macOS `.dmg`.
2. In Finder, open the downloaded disk image, drag BlueBubbles to **Applications**, eject the disk image, and open BlueBubbles from Applications.
3. Follow the setup wizard. Grant **Full Disk Access** when requested. Review any other permission prompts before granting them. Accessibility is optional for basic operation according to the BlueBubbles guide.
4. Follow BlueBubbles' notification setup if prompted. Its guide also links to a manual setup option. This bridge runs on the same Mac and does not need a public tunnel.
5. In the connection settings, set a strong server password and save it. Note the local port, commonly `1234`. Keep the server running and its API private.

## 2. Install Node.js and configure the bridge

Install Node.js from the [official download page](https://nodejs.org/en/download). Choose a release compatible with your macOS version. The bridge requires Node.js 20 or newer. Open **Terminal** from Applications → Utilities and check

```sh
node --version
npm --version
```

If either command is missing, finish installing Node.js and reopen Terminal.

Download the bridge repository from its GitHub page using **Code → Download ZIP**, then extract it in a folder you can find. Alternatively, copy the HTTPS URL from **Code** and run `git clone` followed by that URL in Terminal. If macOS prompts to install command-line tools for Git, follow the prompt or use the ZIP download.

In Terminal, change into the extracted repository folder. You can type `cd ` with a space, drag the folder from Finder into Terminal, then press Return. Run the following commands from that folder

```sh
npm ci
cp .env.example .env
chmod 600 .env
```

Only copy the example on a new installation. Keep your existing `.env` when upgrading.

Edit `.env` and set

```dotenv
BLUEBUBBLES_URL=http://127.0.0.1:1234
BLUEBUBBLES_PASSWORD=your-server-password
IMESSAGE_ADDRESS=your-iphone-sender-handle
CONTROL_PREFIX=!t
```

`IMESSAGE_ADDRESS` is the **iPhone's sender handle**, usually its international phone number or personal Apple Account email. It is not the bridge account email. In Messages, check which identity your iPhone uses when replying to the bridge. Send a manual message from the Mac to that handle first so the direct conversation exists.

### Choose the iPhone's sending identity

On the iPhone, open **Settings → Apps → Messages → Send & Receive**. On older
iOS versions, open **Settings → Messages → Send & Receive**. Under **Start New
Conversations From**, select the phone number or email you want to use. Check
that the address is enabled under **You can receive iMessages to and reply
from**.

This setting applies to new conversations. An existing conversation may keep
its original sending identity. If necessary, start a new conversation with the
bridge's Apple Account email, send a test message, and check its sender on the
Mac. Set `IMESSAGE_ADDRESS` to that exact handle and restart the bridge. The
bridge currently authorizes one sender handle.

See [Apple's instructions](https://support.apple.com/en-gb/101744) for details.

### Receive messages from the database

In **System Preferences → Security & Privacy → Privacy → Full Disk Access**, add the terminal app you use, then quit and reopen it. The bridge reads `~/Library/Messages/chat.db` through the system SQLite command in read-only mode. Set `IMESSAGE_POLL_MS=1000` to poll once per second. It skips historical messages at startup.

Messages stored only in Apple's binary `attributedBody` field are skipped with a warning. The database schema is undocumented and may change. The bridge cannot read messages while the Mac sleeps.

## 3. Pair WhatsApp

```sh
npm start
```

On macOS, the bridge opens the current pairing QR in Preview each time it refreshes. Scan it with **WhatsApp → Settings → Linked Devices → Link a Device**. The QR expires quickly, so use the newest window. The current image is also saved temporarily to `data/pairing.png` for manual access. Keep it private. Wait for `WhatsApp connected`.

Send `!t ON` from your iPhone to the bridge's **separate Apple Account email**. The terminal should report `Driving mode: ON`. Send a WhatsApp to the linked account from another account to test forwarding. Reply normally to send to the latest forwarded chat.

Messages appear as `Ana says: Hola` or `Ana (Family) says: Hola` by default. Group replies return to the group. Historical messages are skipped. Reactions are described in the configured language, for example `Ana reacted 👍 to your message.` See [Reactions](#reactions) for settings.

### Local web interface

The bridge opens a local control panel at startup. It shows WhatsApp connection status, the current pairing QR when needed, driving mode, uptime and message counts for this run. Scan the QR using **WhatsApp → Linked Devices → Link a Device**. The browser refreshes the QR automatically.

The settings panel includes the options in `.env`, grouped by purpose, with help for each field. Choose **Save and restart** to apply changes. The bridge briefly disconnects and opens the new interface after restarting. Driving mode starts with the configured startup status. The BlueBubbles password is never displayed. Leave its field blank to keep the saved password. Existing environment variables supplied by your shell or launch agent can override `.env`.

The interface listens only on `127.0.0.1` and uses a private, per-run link. Set `WEB_UI_OPEN=false` to prevent opening the browser automatically. Set `WEB_UI_ENABLED=false` to disable the interface and return to the Preview QR workflow. Change `WEB_UI_PORT` if port 8765 is already in use. When automatic opening is disabled, the terminal prints the private link. Keep it private. When running as a launch agent, see its stdout log for the link.

### Reactions

`FORWARD_REACTIONS` accepts `none`, `mine` (the default), or `all`. These settings forward incoming emoji reactions to no messages, only your own WhatsApp messages, or all messages respectively. For other people's messages the bridge names the original author when it can identify them. If the author is unavailable, `all` uses a generic message label. Removing a reaction and reactions you make yourself are ignored. Muted chats and driving mode still apply.

When WhatsApp supplies quoted-message metadata, text and media replies to your own messages are labeled e.g. `Ana replied to you: Hello`. Other replies name the original author when available. The bridge keeps a bounded in-memory cache of message authors to help identify replies and reactions. Older messages may lack that information after a restart.

### Choosing a recipient

If two or more different chats were forwarded in the 30 seconds before your reply, the bridge asks who you were replying to. For example

```text
Who were you replying to?
A) John
B) Family
```

Reply with `A`, `B`, or a unique chat name. Groups display and match only the group name. The bridge sends your **original reply** to the selected chat. Conflicting or unrecognized answers cancel the send and produce an explanation. The choice expires after two minutes. If you answer after expiry, the bridge cancels it and asks you to send your message again.

While a choice is pending, incoming WhatsApp messages wait in memory. Once you answer, the bridge forwards them in order. Turning driving mode off or restarting the bridge discards the waiting messages. An expired choice is cleared when you next reply.

Without a clarification or a new conversation command, replies go to the latest forwarded chat. Names at the start of a reply are sent as part of the message. Turning driving mode off or restarting the bridge discards pending choices.

### Start a WhatsApp conversation

With driving mode on, send `Hey WhatsApp` to the bridge. It replies with up to 20 contacts ranked by observed message count, using recency to break ties. To search, say `Hey WhatsApp Anna`. The bridge suggests matching contacts, for example

```text
Choose a recipient. Reply with a letter and your message.
A) Anna García
B) Annd Jones
```

Reply with `A: hola cómo estás?` to send that text to Anna García. You can also say `Alpha hola cómo estás?` if dictation struggles with letters. The list stays fixed until you respond. An unclear reply or another command cancels the selection. After two minutes, a response cancels the selection. Incoming messages wait while a selection is pending.

The bridge uses chat metadata supplied during WhatsApp history sync and counts incoming and outgoing messages it observes, including outside driving mode. Counts reflect the available history and bridge activity. It remembers up to 100 chats. Groups appear by group name. Name searches ignore accents and case and allow small spelling differences. WhatsApp may supply fewer than 20 matches. Names can be missing or duplicated, so check the letter before sending.

The bridge prefers your saved WhatsApp contact name over the name the sender chose. It also uses saved names for group participants when WhatsApp supplies their identity. Contact names and identifiers are stored locally in `data/contact-names.json`.

To prefer names from the Mac Contacts app, enable `MAC_CONTACTS_ENABLED=true`. The contacts must be synced to this Mac. macOS may request Automation permission for the process running the bridge. Set `MAC_CONTACTS_COUNTRY_CODE=34` for Spanish numbers stored without a country code, or use your own country code. Leave it empty to match only international numbers. Numbers shared by multiple contacts are skipped. If the bridge reports no unique phone numbers, check the counts in its warning. `people` is the number of records seen by Contacts, `unreadable` counts records that failed to read, and `withoutPhones` counts records with no phone numbers. `invalidPhones` counts numbers that could not be normalized and `ambiguousPhones` counts numbers shared by different names. Ensure the desired contacts appear in the Mac's Contacts app and that the process running the bridge has permission under System Preferences → Security & Privacy → Privacy → Automation. For Spanish local numbers, set `MAC_CONTACTS_COUNTRY_CODE=34`. Restart after granting permission or changing the configuration. The counts contain no names or numbers.

The bridge uses WhatsApp’s alternate phone IDs and locally available LID mappings to match contacts. If no phone number is available, it falls back to the WhatsApp name. On startup, look for `Mac Contacts loaded: N unique phone numbers`. If that line is missing or a warning appears, check Contacts sync and Automation permissions for the process running the bridge.

Speech recognition can confuse letters such as B and D. Try the phonetic words `Bravo` and `Delta` if needed. The list can be long when read aloud. The bridge sends the message as soon as it recognizes a valid letter and text. If WhatsApp cannot confirm submission, check the chat before retrying to avoid duplicates.

Set `WHATSAPP_COMPOSE_ENABLED=false` to disable this command. Change `WHATSAPP_COMMAND_PREFIX` to customize the spoken prefix. The default is `Hey WhatsApp`. Say the prefix alone to list contacts, or add a name to search. Punctuation between the prefix and name is optional.

Test reading and voice replies with the Tesla parked before relying on them.

### Language and media notices

Set `MESSAGE_LANGUAGE=es` for `Ana dice: Hola`. Supported codes are `en` (default), `es`, `fr`, `de`, `it`, `pt`, `nl` and `ca`. Regional codes such as `es-ES` also work. The setting controls the bridge's wording.

Links in messages and captions are spoken as the domain, such as `link to example.com` or `enlace a example.com`. Paths and query strings are omitted from the spoken text. Set `FORWARD_ORIGINAL_URLS=true` to send the original URLs in a separate iMessage. The default is `false`. Each separate iMessage counts toward the send limits. The bridge never opens links.

When WhatsApp supplies quoted-message metadata, text replies are labeled e.g. `Ana replied to John: Hello`. The quoted message is not repeated. If the original author cannot be identified, the bridge uses a generic reply label.

To replace matching profanity in forwarded text, set `NSFW_REPLACEMENT=BEEP`. An empty value (the default) disables filtering. Lists for all eight supported languages are checked, so mixed-language messages can be filtered too. The filter also runs on transcripts, image descriptions, OCR text and captions. It matches whole words and listed phrases, can miss spelling variants, and can replace innocent uses or names. Attachments and their contents remain unchanged. Review [data credits](assets/CREDITS.md) before redistribution.

Emojis are removed from sender and group names unless they make up more than half of the visible characters. Joined emojis and flags each count as one character. Spaces are excluded from the count.

With `MEDIA_NOTIFICATIONS=true` (default), photos, stickers, voice memos, audio files, videos, documents, contacts and locations generate text notices such as `John sent a sticker`. Captions are included when present. Set it to `false` to skip notices while still forwarding captions.

The bridge ignores messages from muted WhatsApp chats and groups by default. Set `IGNORE_MUTED_CHATS=false` to forward them too. Mute changes and expiry times are taken from the linked WhatsApp session and saved in `DATA_DIR/chat-mutes.json`. Unknown chats are forwarded until WhatsApp syncs their settings. The bridge checks again before sending queued messages and attachments. With `DEBUG_MODE=true`, skipped messages log a `mute.decision` event with the chat ID. Muted chats remain available when you deliberately start a conversation.

Set `DEBUG_MODE=true` to see `mute.sync` for received settings and `mute.check` for each incoming message or reaction. The logs show the chat ID, the source of the setting, and whether the bridge allowed or skipped the message. An unknown status means no setting was received for that ID. A history entry without a mute field is treated as unmuted. Logs contain private chat IDs.

Set `WHATSAPP_SYNC_FULL_HISTORY=true` to ask Baileys to request full history and accept full history events. The default is `false`. This can increase sync time, storage and network use. WhatsApp decides what to send, especially for an existing linked session. The setting does not guarantee that mute settings for every group will arrive. Restart the bridge after changing it. History is used for metadata and is not forwarded.

Contact notices include the shared contact names when available. Location notices use the name or address supplied by WhatsApp, or the caption for a live location. Coordinates alone produce a generic location notice. The bridge does not perform reverse geocoding or send coordinates to a map service.

### Optional attachment forwarding

To test actual files, set the types you want in `.env` and restart the bridge

```dotenv
MEDIA_FORWARD_TYPES=image,sticker,voice,audio,video,document
MEDIA_MAX_MB=10
```

An empty `MEDIA_FORWARD_TYPES` disables file downloads. Select any subset of the listed types. With notices enabled, the bridge sends the text notice first, then the attachment. Both count toward the message limits. Files larger than the limit, unavailable downloads and failed uploads retain the text notice when enabled. Up to two downloads run concurrently.

Photos, videos and documents are sent as attachments. Stickers are sent as image files and voice notes as audio files. Native sticker or voice-bubble presentation is not guaranteed. View-once media is never downloaded. Contacts and locations remain text notices. Attachment forwarding keeps files in memory. Optional voice transcription uses temporary files as described below.

### Optional local video descriptions and transcription

Set `VIDEO_DESCRIPTIONS=true` to describe sampled video frames with the same local vision server used for images. Set `VIDEO_TRANSCRIPTION=true` to transcribe the audio with whisper.cpp. Either option works independently of `IMAGE_DESCRIPTIONS` and `VOICE_TRANSCRIPTION`. Configure `LLAMA_CPP_DIR` or `VISION_SERVER_URL` for frames, and `WHISPER_CPP_BIN`, `WHISPER_CPP_MODEL` and `FFMPEG_BIN` for audio as described below.

```dotenv
VIDEO_DESCRIPTIONS=true
VIDEO_TRANSCRIPTION=true
VIDEO_DESCRIPTION_FRAMES=3
VIDEO_DESCRIPTION_MAX_SECONDS=60
FFPROBE_BIN=
```

The bridge samples 1–5 frames across the first configured number of seconds. `ffprobe` defaults to the executable beside `FFMPEG_BIN`, or to `ffprobe` on PATH. The audio is limited to the shorter of the video limit and `TRANSCRIPTION_MAX_SECONDS`. Whisper transcribes speech in its original language using `TRANSCRIPTION_LANGUAGE`. Frame descriptions follow the image translation settings. When both succeed, their text is included in one iMessage with separate scene and speech labels. Captions are included too. A missing audio track or failed frame does not prevent the other results from being sent.

Frame sampling can miss fast actions, and Whisper does not describe music or sound effects. Processing can take several minutes on older Macs. Temporary files are removed after processing. Attachment forwarding remains controlled by `MEDIA_FORWARD_TYPES`.

BlueBubbles may require macOS Automation permission for attachment sending. Keep its API private. Test on your iPhone first. Tesla may only read the text notice aloud.

### Optional voice memo transcription

The bridge can transcribe WhatsApp voice memos locally with whisper.cpp and FFmpeg. It sends a message such as `Ana sent a voice memo: See you at six.` The notice uses `MESSAGE_LANGUAGE`, including for groups. The transcript remains in the spoken language.

Install FFmpeg and CMake for your Mac, then build [whisper.cpp](https://github.com/ggml-org/whisper.cpp) and download a multilingual model. For example, from a directory outside this project

```sh
git clone https://github.com/ggml-org/whisper.cpp.git
cd whisper.cpp
cmake -B build
cmake --build build --config Release -j 2
sh ./models/download-ggml-model.sh base
pwd -P
ls -l build/bin/whisper-cli models/ggml-base.bin
command -v ffmpeg
```

### Find the paths for .env

Run the last three commands above while still inside the `whisper.cpp` directory. For example, if `pwd -P` prints `/Users/you/whisper.cpp`, the executable and model paths are

- `/Users/you/whisper.cpp/build/bin/whisper-cli`
- `/Users/you/whisper.cpp/models/ggml-base.bin`

The `ls` command should show both files. If the executable is elsewhere, locate it with `find build -type f -name whisper-cli` and append the returned path to the directory printed by `pwd -P`. If the model is missing, rerun `sh ./models/download-ggml-model.sh base` from the `whisper.cpp` directory.

`command -v ffmpeg` prints the FFmpeg executable path, often `/usr/local/bin/ffmpeg` on Intel Macs or `/opt/homebrew/bin/ffmpeg` on Apple silicon. Use the actual output. If it prints nothing, install FFmpeg first.

Open the bridge project's `.env` and enter those absolute paths. For the example directory above, the settings would be

```dotenv
VOICE_TRANSCRIPTION=true
TRANSCRIPTION_ENGINE=whisper-cpp
WHISPER_CPP_BIN=/Users/you/whisper.cpp/build/bin/whisper-cli
WHISPER_CPP_MODEL=/Users/you/whisper.cpp/models/ggml-base.bin
FFMPEG_BIN=/usr/local/bin/ffmpeg
TRANSCRIPTION_LANGUAGE=auto
TRANSCRIPTION_MAX_SECONDS=120
TRANSCRIPTION_TIMEOUT_SECONDS=180
```

Replace the example paths with yours. If a path contains spaces, put it in double quotes. Use full paths for the launch agent because its command search path may differ from Terminal's. Set `TRANSCRIPTION_LANGUAGE=es` to always recognize Spanish, or leave it at `auto`. This setting is independent of `MESSAGE_LANGUAGE`. A multilingual model such as `base` supports language detection. English-only models are unsuitable for Spanish.

With `TRANSCRIPTION_LANGUAGE=auto`, whisper.cpp detects the spoken language when using a multilingual model. Detection can be wrong, especially for short clips. An English-only model cannot recognize other languages reliably.

Restart the bridge and test with a short voice memo. Incoming messages wait in memory and are processed in order, including voice memos and images. If transcription fails or exceeds the limits, the bridge sends the voice memo notice without a transcript. Original audio is forwarded separately only if `voice` is in `MEDIA_FORWARD_TYPES`. Transcription uses temporary local files that are removed after processing. Recognition can be inaccurate and speed depends on the Mac and model. Turning driving mode off or restarting the bridge discards waiting messages.

### Optional local image descriptions

Set `IMAGE_DESCRIPTIONS=true` to describe JPEG and PNG photos locally. The bridge sends a notice such as `Ana sent an image: A dog sleeping on a sofa.` Descriptions are generated in English. Enable the optional offline translator below to use `MESSAGE_LANGUAGE` for descriptions. Original captions are included on a separate line. Image attachment forwarding remains controlled by `MEDIA_FORWARD_TYPES`. Stickers are described using their first frame when supported by your local FFmpeg installation. Set `FFMPEG_BIN` to the executable if `ffmpeg` is not on the bridge's PATH. Animated stickers use only the first frame. If conversion fails, the bridge falls back to the sticker notice.

This requires a local [llama.cpp](https://github.com/ggml-org/llama.cpp) server and a vision model. A small starting point is [SmolVLM-500M-Instruct](https://huggingface.co/ggml-org/SmolVLM-500M-Instruct-GGUF). Its descriptions can be inaccurate and multilingual output may be limited. Larger compatible models may improve quality at the cost of memory and speed.

### Optional text recognition before image descriptions

Set `IMAGE_OCR=true` alongside `IMAGE_DESCRIPTIONS=true` to try local Tesseract OCR first. If it finds enough high-confidence text covering a substantial part of the image, the bridge forwards the recognized text. Otherwise it asks the vision model for a scene description. OCR is a heuristic and can misread screenshots or miss text. Recognized text is limited to 1,000 characters and stays in the image's original language.

Install [Tesseract](https://github.com/tesseract-ocr/tesseract) and its language data on the Mac. With Homebrew, for example

```sh
brew install tesseract
brew install tesseract-lang
tesseract --list-langs
command -v tesseract
```

Set `TESSERACT_BIN` to the absolute path printed by `command -v` if needed. Tesseract needs a trained-data file for each language it should read. These files contain the recognition model for the writing in the image. Homebrew's `tesseract-lang` installs the language data. Run `tesseract --list-langs` to see which models are available.

Leave `TESSERACT_LANGUAGES` empty to use the mapping below from `MESSAGE_LANGUAGE`. These settings concern the text **in the image**. For screenshots in another language, set `TESSERACT_LANGUAGES` to the appropriate installed code, or combine codes with `+`, such as `eng+spa`.

| `MESSAGE_LANGUAGE` | Default Tesseract model |
| ------------------ | ----------------------- |
| `en`               | `eng` (English)         |
| `es`               | `spa` (Spanish)         |
| `fr`               | `fra` (French)          |
| `de`               | `deu` (German)          |
| `it`               | `ita` (Italian)         |
| `pt`               | `por` (Portuguese)      |
| `nl`               | `nld` (Dutch)           |
| `ca`               | `cat` (Catalan)         |

#### Manual language data on older Macs

Normally Homebrew installs the models where Tesseract can find them. Leave `TESSDATA_PREFIX` unset in that case.

If Homebrew cannot install `tesseract-lang` and your existing Tesseract executable works, you can download the required models into your home directory. For Spanish, run

```sh
mkdir -p "$HOME/tessdata"
curl -fL https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/main/spa.traineddata -o "$HOME/tessdata/spa.traineddata"
TESSDATA_PREFIX="$HOME/tessdata" tesseract --list-langs
printf '%s\n' "$HOME/tessdata"
```

The language list should include `spa`. For English as well, download `eng.traineddata` into the same folder from the [official model repository](https://github.com/tesseract-ocr/tessdata_fast).

Add the absolute path printed above to the bridge's `.env`, for example

```dotenv
TESSDATA_PREFIX=/Users/you/tessdata
TESSERACT_LANGUAGES=spa
```

Replace `/Users/you/tessdata` with your own path. `TESSDATA_PREFIX` is read by Tesseract and inherited from the bridge's environment. Every language requested in `TESSERACT_LANGUAGES` must be present in that folder. Restart the bridge after editing `.env`.

For all available models, see [Tesseract's language-data list](https://tesseract-ocr.github.io/tessdoc/Data-Files.html). Set `OCR_TIMEOUT_SECONDS=30` to adjust the OCR timeout. If OCR fails, the bridge falls back to the vision model.

Vision descriptions are requested in `MESSAGE_LANGUAGE`. If local language detection identifies an English response in another configured language, the bridge asks the local model to translate it. If translation fails or still appears English, the bridge sends the original English description. Language detection and translation can be inaccurate, especially for short sentences. OCR preserves the original writing rather than translating it. Audio language detection remains independent of the output language.

### Set up llama.cpp

Clone and build llama.cpp outside this project

```sh
git clone https://github.com/ggml-org/llama.cpp.git
cd llama.cpp
cmake -B build
cmake --build build --config Release -j 2 --target llama-server
pwd -P
```

The Git checkout contains the server source. Download the two model files once into its `models` folder. If you already downloaded them, place them there using these exact filenames

- `SmolVLM-500M-Instruct-Q8_0.gguf`
- `mmproj-SmolVLM-500M-Instruct-Q8_0.gguf`

Get the files from the [model repository](https://huggingface.co/ggml-org/SmolVLM-500M-Instruct-GGUF/tree/main). For example, from inside `llama.cpp`

```sh
curl -fL -o models/SmolVLM-500M-Instruct-Q8_0.gguf https://huggingface.co/ggml-org/SmolVLM-500M-Instruct-GGUF/resolve/main/SmolVLM-500M-Instruct-Q8_0.gguf
curl -fL -o models/mmproj-SmolVLM-500M-Instruct-Q8_0.gguf https://huggingface.co/ggml-org/SmolVLM-500M-Instruct-GGUF/resolve/main/mmproj-SmolVLM-500M-Instruct-Q8_0.gguf
```

Check the installation from inside `llama.cpp`

```sh
ls -l build/bin/llama-server models/SmolVLM-500M-Instruct-Q8_0.gguf models/mmproj-SmolVLM-500M-Instruct-Q8_0.gguf
```

Set these values in the bridge's `.env`. Replace the directory with the absolute path printed by `pwd -P`

```dotenv
IMAGE_DESCRIPTIONS=true
LLAMA_CPP_DIR=/Users/you/llama.cpp
VISION_SERVER_URL=http://127.0.0.1:8080
VISION_TIMEOUT_SECONDS=120
```

Restart the bridge. It starts the server automatically using the executable and models in that folder, and stops the server it started when the bridge exits. This also works with the existing launch agent. A server already responding at the configured address is reused and left running. Leave `LLAMA_CPP_DIR` empty to manage the server yourself.

Incoming messages, including images and voice memos, are queued in memory and processed in order. A second image waits for the first description. If the server cannot start or a request times out, the bridge sends the ordinary image notice. Turning driving mode off or restarting the bridge discards waiting messages. View-once images are never downloaded. The existing `MEDIA_MAX_MB` limit also applies.

On an older Intel Mac, building llama.cpp depends on your Xcode toolchain and the chosen revision. CPU inference speed and model quality should be tested on that Mac. The bridge accepts only a loopback HTTP address and refuses redirects.

#### Optional offline image translation

The vision model describes images in English. To translate those descriptions
into `MESSAGE_LANGUAGE`, install Argos Translate and the English-to-target
language package. For Spanish, create a Python virtual environment outside this
project and install the package

```sh
python3 -m venv "$HOME/argos-bridge"
"$HOME/argos-bridge/bin/pip" install argostranslate
"$HOME/argos-bridge/bin/argospm" update
"$HOME/argos-bridge/bin/argospm" install translate-en_es
ARGOS_CHUNK_TYPE=MINISBD "$HOME/argos-bridge/bin/argos-translate" --from-lang en --to-lang es "A dog sleeps on a sofa."
```

##### Troubleshooting installation on older Intel Macs

If pip tries to compile `sentencepiece` and fails, upgrade the tools inside
the same virtual environment and ask pip to use a prebuilt wheel for that
dependency

```sh
"$HOME/argos-bridge/bin/python" -m pip install --upgrade pip setuptools wheel
"$HOME/argos-bridge/bin/python" -m pip install --only-binary=sentencepiece argostranslate
"$HOME/argos-bridge/bin/python" -c "import argostranslate.translate; print('OK')"
```

This worked on an Intel Mac with Python 3.10. If pip reports that no matching
`sentencepiece` distribution is available, check your Python version and
architecture with the commands below. Available wheels depend on both and on
macOS compatibility.

```sh
"$HOME/argos-bridge/bin/python" --version
"$HOME/argos-bridge/bin/python" -c "import platform; print(platform.machine())"
```

Once the import prints `OK`, continue with the `argospm update` and
`argospm install translate-en_es` commands above. Keep
`ARGOS_TRANSLATE_BIN` pointing to the executable in this same virtual
environment.

Installation requires internet access. Check that the translation test prints
Spanish. On older Macs, Python and available package versions may affect
installation. For other languages, install the matching English-to-target
package using `argospm search --from-lang en --to-lang fr` with your target code.

Set the following in `.env`, replacing `you` with your macOS username

```dotenv
IMAGE_TRANSLATION=true
ARGOS_TRANSLATE_BIN=/Users/you/argos-bridge/bin/argos-translate
ARGOS_CHUNK_TYPE=MINISBD
IMAGE_TRANSLATION_TIMEOUT_SECONDS=60
```

Restart the bridge. Translation is optional and applies to image and sticker
descriptions when `IMAGE_DESCRIPTIONS=true`. English output needs no
translation. If the translator is missing, times out or returns an unusable
result, the bridge forwards the original English description. Test the installed
language package before relying on its output. OCR text remains in the
image's original language.

##### Warm up MiniSBD and measure latency

The bridge defaults to `ARGOS_CHUNK_TYPE=MINISBD` for its translation
subprocesses. MiniSBD splits sentences and may download a model on first use
if the installed package does not include one. While online, run the
translation test above for each target language as the same macOS user that
runs the bridge. Then repeat it without a network connection to verify offline
operation. See [Argos offline guidance](https://argos-translate.readthedocs.io/en/latest/source/troubleshooting.html).

To measure total startup and translation time

```sh
time env ARGOS_CHUNK_TYPE=MINISBD "$HOME/argos-bridge/bin/argos-translate" --from-lang en --to-lang es "Hello, how are you?"
```

A few seconds can be normal on an older Mac. The bridge starts a new
`argos-translate` process for each description, so Python and model loading
can dominate the time even after warm-up. MiniSBD can reduce sentence-splitting
overhead. It does not keep the translation model loaded. If processing is too
slow, increase `IMAGE_TRANSLATION_TIMEOUT_SECONDS` as needed or disable
translation. Incoming messages wait while processing completes.

## 4. Automate driving mode

Forwarding only happens while driving mode is enabled. This keeps everyday
WhatsApp activity from filling your iPhone with messages. The bridge can stay
connected to WhatsApp while forwarding is off. It may still observe chat
activity and update local contact information for conversation selection.

Create personal automations in **Shortcuts → Automation** on the iPhone. Select **Run Immediately** and use **Send Message** to the bridge Apple Account email.

For Bluetooth and home location together, use these four automations

| Trigger                      | Message     |
| ---------------------------- | ----------- |
| Tesla Bluetooth connected    | `!t BTON`   |
| Tesla Bluetooth disconnected | `!t BTOFF`  |
| Leave Home                   | `!t LEAVE`  |
| Arrive Home                  | `!t ARRIVE` |

Forwarding starts when Bluetooth is connected **and** you have left home. Disconnecting or arriving home stops it. Location triggers can be delayed. Bluetooth can connect while the car is parked near your house, which is why the home condition is useful.

### Alternative using an NFC tag

The iPhone's **Leave Home** trigger can be unreliable. You can place an NFC tag near the phone charger in your car and create a Shortcuts automation that sends `!t ON` to the bridge when the phone scans the tag. Test the tag placement while parked.

Create a second automation that sends `!t OFF` when the Tesla Bluetooth disconnects, when you arrive home, or when the iPhone joins your home Wi-Fi network. You can use more than one of these triggers. Choose **Run Immediately** where available and verify each automation sends to the bridge's iMessage address.

For simpler automation, use `!t ON` and `!t OFF` directly on any triggers you choose. These bypass the two-condition check. `!t STATUS` returns the current mode. You can change `CONTROL_PREFIX` to a unique value and must then update the messages in every automation.

All controls require the prefix. Bare `ON` and `OFF` are treated as WhatsApp replies, so they cannot accidentally toggle forwarding.

Driving mode starts with a deadline of `DRIVING_HOURS` (default 5). Each new `ON`, `BTON`, or `LEAVE` command while driving resets the deadline to the full duration, even if no disconnect or arrival command was received. Starting automatically still requires both Bluetooth and away signals. A successful WhatsApp reply from your iPhone in the last `DRIVING_ACTIVITY_MINUTES` (default 30) postpones the deadline until that activity window ends.

Before shutting down on timeout, the bridge sends a warning in `MESSAGE_LANGUAGE`. The warning asks whether to keep driving mode on for another `DRIVING_EXTENSION_HOURS` (default 1). Reply **YES** (or the equivalent in `MESSAGE_LANGUAGE`) to extend it, or **NO** to stop immediately. If you do not answer within `DRIVING_WARNING_RESPONSE_SECONDS` (default 120), it stops. An unrecognized answer leaves the question pending. Incoming WhatsApp messages wait in memory during the question and resume after YES. Stopping or restarting discards waiting messages. If the warning cannot be sent after three attempts, the bridge stops for safety.

The warning response window starts when the Mac records iMessage delivery. The same rule applies to recipient clarification and new chat selection, each with a 120 second response window. If delivery is never recorded, the bridge waits up to `QUESTION_DELIVERY_MAX_SECONDS` (default 900) and then starts the response window. If the database cannot be read before sending, the window starts at submission. Delivery can be recorded by any Apple device on the receiving account and does not confirm the car displayed the message.

The start confirmation is delayed by `DRIVING_CONFIRMATION_DELAY_SECONDS` (default 10, set to 0 for immediate delivery). This gives the car time to connect. The time comes from the Mac's local clock and the wording follows `MESSAGE_LANGUAGE`. When conversation creation is enabled, the confirmation also tells you the configured command, and asks you to reply with the prefix alone or with the person’s name. The prefix comes from `WHATSAPP_COMMAND_PREFIX`.

With `DRIVING_CONFIRMATION_JOKE=true`, the bridge draws from a shuffled local collection of short jokes per supported language. It avoids repeats until that language's collection is exhausted during the current process. The offline collections use language-specific sources where available. Collection sizes vary considerably, especially for Dutch and Catalan. Some jokes may be unsuitable or awkward. See [data credits](assets/CREDITS.md).

Set `DRIVING_CONFIRMATION=false` to disable the confirmation. Set `DRIVING_CONFIRMATION_JOKE=true` to add a short joke in the selected language. Jokes are off by default. Confirmations count toward the normal iMessage limits. With `CONTROL_ACK=true`, other control events also receive acknowledgments.

When an active driving session ends through `OFF`, `BTOFF`, or `ARRIVE`, the bridge sends an iMessage explaining the reason in `MESSAGE_LANGUAGE`. This also works with `CONTROL_ACK=false` and counts toward the normal message limits. Timeout shutdowns do not send this additional message.

The startup settings `START_DRIVING_ON`, `START_AT_HOME`, and `START_BLUETOOTH_CONNECTED` accept `true` or `false`. Their defaults are `false`, `true`, and `false` respectively. Each setting is independent. Starting with driving mode on starts a fresh timeout and sends the usual start confirmation if enabled. Starting with driving mode off keeps forwarding off until an ON command or a positive signal with both Bluetooth and away set. Manual OFF, Bluetooth disconnection and arriving home stop forwarding immediately.

## 5. Start automatically on macOS

First verify the bridge works in Terminal. Stop the foreground instance with `Ctrl+C`, then run

```sh
npm run service:install
npm run service:status
```

This installs a per-user LaunchAgent at `~/Library/LaunchAgents/local.whatsapp-imessage-bridge.plist`. It starts at **user login**, restarts if the process exits, and uses `caffeinate -is` while running. Keep the Mac plugged in and its lid open, or use a supported external-display setup. The display can sleep.

Add BlueBubbles to **System Preferences → Users & Groups → Login Items** so it starts at login too. Messages must remain signed in. Terminal's Full Disk Access does not automatically grant the launch agent access. Grant Full Disk Access to the Node executable shown by `which node` (the installer uses the running Node executable), then restart the agent. This grants broad file access to programs using that executable. If access remains blocked, run the bridge in the permitted terminal.

Logs are in `~/Library/Logs/whatsapp-imessage-bridge/`. To follow them

```sh
tail -f ~/Library/Logs/whatsapp-imessage-bridge/stdout.log ~/Library/Logs/whatsapp-imessage-bridge/stderr.log
```

To stop and remove the agent

```sh
npm run service:uninstall
```

Reinstall after moving the project or changing the Node executable. Do not run `npm start` alongside the agent. The installer does not change login, sleep or privacy settings.

## First test and upgrades

1. While parked, run npm start in the project folder. Look for
   Bridge version: <version> (<commit>) and WhatsApp connected. A ZIP
   install may show Git revision unavailable. A modified checkout may show
   modified after the commit.
2. Send !t ON from the authorized iPhone to the bridge. Check the welcome
   on the iPhone, then send a harmless WhatsApp test message from another
   account. Check the sender and reply destination before testing in the car.
3. Send !t OFF and confirm forwarding stops. Test Bluetooth and location
   automations separately while parked. Change !t if you set a different
   CONTROL_PREFIX.

When upgrading, stop the running bridge first, update the code, run
npm ci in the project folder and restart. Keep your private .env and
data/ directory. Check the version and commit in the new startup log.
For a launch agent, restart it after updating and check its log as well.

## Debug mode

Set `DEBUG_MODE=true` in `.env` and restart the bridge to log additional diagnostics. A `settings` line summarizes the selected message language and enabled features without logging credentials, addresses or paths. For example, `contact.resolve` reports whether a Mac or WhatsApp name was selected, the ID type, whether a phone mapping was available and why a Mac match was missed. `vision.language` reports the requested and detected language codes for the initial description and any translation. `ocr.result` reports whether OCR found text or failed.

With debug mode enabled, `vision.translation` includes the original description, any translated text, and the outcome. `contacts.read` reports the read outcome, elapsed time and counts. `contact.resolve` includes the WhatsApp identifier, mapped phone, candidate names and the Mac match result. These logs can contain private message content and contact information. Review and redact them before sharing. Credentials and image data are excluded. If translation fails, the bridge keeps the original English description. Language detection is approximate. Set `DEBUG_MODE=false` and restart when finished. Launch-agent logs are in `~/Library/Logs/whatsapp-imessage-bridge/`.

## Troubleshooting

- **No QR or pairing fails** — stop other bridge instances, run `npm start` interactively and scan the latest QR opened in Preview from Linked Devices. If Preview did not open, open `data/pairing.png` in Finder. To re-pair after logout, stop the bridge and remove only `data/whatsapp-auth`.
- **BlueBubbles HTTP 401** — check the server password in `.env`. A bare request to `/api/v1/ping` without a password normally returns 401.
- **Connection refused** — check that BlueBubbles is running and the URL and port match its local settings.
- **Database access error** — check Full Disk Access for the process actually running the bridge. Check that the logged-in user owns the Messages session.
- **Controls ignored** — check the sender handle, prefix and database warnings about unsupported text.
- **Slow delivery** — compare the time in Messages with the bridge log. The Mac must be awake for database polling.

## Privacy and development

Keep `.env`, `data/`, WhatsApp session credentials and QR codes private. The bridge handles decrypted message text. The local state includes recent chat identifiers for reply routing and, when conversation creation is enabled, recent chat names and activity times. WhatsApp credentials, contact-name caches and state files are stored under DATA_DIR. These files are not encrypted by the bridge. Restrict access to the Mac and its backups. Driving mode controls forwarding; it does not disconnect WhatsApp. Filtering applies to forwarded text and does not sanitize original attachments. Only the configured iMessage sender can control the bridge or submit replies. Rate limits are configurable with `MAX_MESSAGES_PER_DAY` and `MAX_MESSAGES_PER_MINUTE`.

```sh
npm test
```

Tests use synthetic data. Live Apple, WhatsApp and Tesla behavior depends on your devices and accounts.

## Author

Juan Irache

## License

This project is licensed under the [Apache License 2.0](LICENSE). You may use, modify and distribute it under those terms, including commercially. The license includes a limited contributor patent grant and a warranty disclaimer.

Dependencies and optional model weights retain their own licenses. Check their terms and preserve required notices when redistributing them. Names and trademarks belong to their respective owners.
