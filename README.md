# Lexicon

Bilingual dictionaries **English ↔ French, German, Spanish, Russian**, from the English Wiktionary.
A sister of the [Sanskrit Dictionary](https://skd.gtnmtn.org/v2/), with the same design.

- **Both directions.** French → English shows Wiktionary's French entries: meanings with tags (*masculine*,
  *informal* …), examples with their translation, pronunciation (IPA and a recording), synonyms, derived terms,
  etymology, and the full conjugation or declension. English → French shows the translation tables, grouped
  by sense, then equivalents found in the French entries; every word opens its own entry.
- **Inflected forms.** Type *allions*, *ging*, *fue* or *шёл* and you get *aller*, *gehen*, *ir*/*ser*, *идти*,
  with the form described. A word that is both a headword and a form says so (*livre*: also a form of *livrer*).
- **Forgiving search.** Accents and Russian stress marks are optional (*ete* finds *été*); typing Cyrillic
  switches to Russian; suggestions as you type, including forms.
- **Links for everything:** `#fr/aller` (French → English), `#en-fr/go` (English → French).
- **Light:** the data is read in small pieces from [lex-data](https://github.com/nandatara/lex-data) on GitHub;
  nothing is loaded until it is needed.

Run locally with the two repositories side by side (`lex/lex-web`, `lex/lex-data`):

```
cd ~/Documents/Projects/lex
python -m http.server 8000
```

and open http://localhost:8000/lex-web/ (it then reads `../lex-data/v1`; `?data=URL` chooses another copy).

Data: the English Wiktionary via Wiktextract (kaikki.org), CC BY-SA 3.0 and GFDL.
