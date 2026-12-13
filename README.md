# VocaSnap

VocaSnap is an English–Vietnamese dictionary for Chrome. Translate text as you read, hear UK or US pronunciation, and turn words into flashcards.

## Install in Chrome

1. [Download VocaSnap as a ZIP](https://github.com/CongDon1207/VocaSnap/archive/refs/heads/main.zip) and extract it to a folder you plan to keep.
2. Open `chrome://extensions/` and turn on **Developer mode**.
3. Click **Load unpacked** and select the folder containing [`manifest.json`](manifest.json).
4. Pin VocaSnap from the **Extensions** menu and refresh open webpages.

No build step or API key is required.

## Look up, save, and review

| Task | How |
| --- | --- |
| Translate | Highlight a word or passage on a webpage. |
| Quick lookup | Paste text into VocaSnap’s second tab and press `Ctrl+Enter`. |
| Save | Click the star on the lookup card or press `Alt+S`. |
| Review | Open the third tab. Press `Space` to flip, `←` to practice again, or `→` to mark as mastered. |
| Back up | Export JSON from Settings before uninstalling. Restoring keeps existing entries. |

## Data and sources

Chrome stores your vocabulary locally. Lookups send selected text to online services. Turn off automatic context translation in Settings to exclude the surrounding sentence.

Dictionary results include adapted [Wiktionary](https://en.wiktionary.org/) entries via [FreeDictionaryAPI.com](https://freedictionaryapi.com/) under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
