# Names

Whenever something needs a name, the app offers **three suggestions**. One click takes a suggestion, "New suggestions" rolls again,
and the field can always be edited or filled in freely (D-78).

The idea of building names from beginnings and endings for each naming style is inspired by *The Nomicon* (Matt Finch).
All syllables, descriptions and examples are **our own** (D-79).

## In the game

```
┌ Found a city ────────────────────────────────────┐
│ Name  [ Skarnvik                              ]  │
│ (Skarnvik)  (Hallmund)  (Brennastad)      [↻]    │
│ Style: Norse, from the Ulfrings       [Change]   │
└──────────────────────────────────────────────────┘
```

- **Creating a race** includes choosing its naming style. The style that fits the kind is preselected, for example Dwarven for dwarves.
  Every style is available here, whatever the lobby option says.
- **Everything belonging to the race** then takes its suggestions from that style: cities, avatars, orders, armies, artifacts, territory.
- **Subraces** start with the style of their parent race and can choose another one.
- **Everything without a race** uses the world style: the world itself, regions, seas, mountains, rivers and independent avatars.
  The world style is chosen in the set-up. Default: mixed, which picks a different style for each suggestion.

### Lobby option: other naming styles

| Setting | Effect | Default |
|---|---|---|
| On | "Change" at every name offers all styles, for that one name only | without a GM |
| Off | Suggestions come only from the race's style or the world style. The GM can still use all styles | with a GM |

The option only affects suggestions. What someone types is never restricted (D-80).

## Choosing a style

The picker must be understandable without any knowledge of languages. Each style shows:

- a plain name and one sentence on how it sounds,
- **three live examples**: a person, a place and a people, with a button for new ones,
- a mark if another race in this world already uses it. That is allowed, but the peoples then sound alike.

Styles are arranged in the groups below. The names of real languages mean "inspired by". They do not claim to be correct names.

## The 24 styles

The examples are drafts (D-81).

| Group | Style | German | Sounds | Person · place · people |
|---|---|---|---|---|
| Europe | English | Englisch | sturdy and familiar | Edrith · Harrowmere · Marlings |
| | Celtic | Keltisch | soft and melodic | Caelwen · Dunmorra · Brannach |
| | Norse | Nordisch | hard and short | Hjaldis · Skarnvik · Ulfrings |
| | German | Deutsch | solid, with compound words | Gerwald · Falkenried · Hardunger |
| | French | Französisch | elegant and courtly | Aurelin · Montvaire · Valterois |
| | Italian | Italienisch | bright, ends in vowels | Bellandro · Castelvara · Toresi |
| | Spanish | Spanisch | proud and rolling | Esperanda · Valdorrosa · Merantes |
| | Greek | Griechisch | classical and learned | Theokleia · Kallipyra · Arkeidai |
| | Slavic | Slawisch | deep and rich in consonants | Dragomira · Zelengrad · Vostrani |
| Middle East and Africa | Arabic and Persian | Arabisch und Persisch | long vowels, warm and grand | Farzahir · Qasrazar · Zahirun |
| | Egyptian | Ägyptisch | solemn and ancient | Neferkhet · Per-Sekhat · Khemreti |
| | West African | Westafrikanisch | rhythmic and open | Adewura · Kumbasi · Olurani |
| Asia and Pacific | Indian | Indisch | flowing, many syllables | Ashvari · Kamalpura · Meghadi |
| | Japanese | Japanisch | clear, even syllables | Harukage · Shirosawa · Kazemori |
| | Chinese | Chinesisch | short syllables, family name first | Lin Yaoshan · Yunzhou · Heiren |
| | Polynesian | Polynesisch | many vowels, gentle | Manaluhi · Hanamoa · Kaimoana |
| Americas | Mesoamerican | Mesoamerikanisch | sharp tl, x and tz sounds | Itzcali · Tepenahuac · Chimalteca |
| Fantasy | Elven | Elfisch | light and gliding | Saelith · Ilvanora · Aerindi |
| | Dwarven | Zwergisch | heavy and rumbling | Brokka · Durnhold · Thrumdain |
| | Orcish | Orkisch | rough and barked | Grashka · Ugrok · Morgat |
| | Draconic | Drachisch | hissing and mighty | Vazzirath · Szarkhen · Ixhari |
| | Fey | Feenhaft | playful, made of real words | Thistlewyn · Glimmerdell · Moonlings |
| | Ancient | Uralt | short, primeval, for gods and lost cultures | Uru-Amat · Tolkaan · Omarru |
| | Eerie | Unheimlich | strange and threatening | Nhualeth · Quogmar · Vheskari |

Preselected styles: humans English, elves Elven, dwarves Dwarven, halflings English, gnomes German, orcs and goblins Orcish,
trolls and giants Norse, tree folk and fairies Fey, dragons, dragonfolk and lizardfolk Draconic, merfolk Polynesian,
fiend-blooded and insect folk Eerie, other animal folk Celtic. Everything else uses the world style.

## Which kinds of names

| Named object | Built from |
|---|---|
| Race, subrace | People |
| City, region, landmark | Place, partly with an ending such as "-hold" or "-mere" |
| Sea, river, mountains, forest | Place plus a word for the kind: "the Skarn Mountains", "Skarngebirge" |
| Avatar | Person, with a filter: feminine, masculine or any. Optional epithet |
| Order, army | A pattern: "Wardens of Skarnvik", "The Silver Lanterns" |
| Artifact | A pattern: "Hjaldis' Oath", "The Ember Crown" |
| World | Place, or a pattern |
| Age | A pattern using what happened in it, for example a large war |

- **Descriptive parts** ("Wardens of", "the Unbroken") come from our own word lists in both languages.
  They use the language of the lobby, so that all names in a world match. German patterns are written separately, not translated word for word,
  because of gender and case.
- A player's own name in the lobby gets no suggestions.

## Quality of the suggestions

- The three suggestions differ clearly, for example in their beginning.
- Names already used in this world are not suggested. Typing one gives a hint but is allowed.
- Hard-to-read letter sequences and triple letters are smoothed out or rejected.
- A blocklist in English and German catches unfortunate results.
- **Respect for real cultures:** no caricatures, no names of real deities or holy places as building blocks.
  Where possible, someone who knows the language checks the style before launch.

## Technical notes

- One readable JSON file per style, holding the description in both languages, beginnings, middles and endings for each kind, and joining rules.
  A new style needs a new file but no code.
- Goal per style and kind: at least 40 beginnings and 40 endings, which makes 1,600 or more names.
- Suggestions are made in the browser and cost no time on the server. Only the chosen name is stored, as text.
  Changing a style file later never changes an existing world.
- The style is stored with the race, the world style and the option with the lobby settings.
- Automatic tests create 10,000 names per style and check length, duplicates, letter sequences and the blocklist.
- **Clean origin:** the style files are written from general knowledge of the sounds of each language, never from the tables of *The Nomicon*.
