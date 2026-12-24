export default {
  "settings": {
    "categories": {
      "filters": "Filtre",
      "autoReply": "Autosvar"
    }
  },
  "managesieve": {
    "title": "Filtre",
    "description": "Tilføj egne regler for, hvordan beskeder behandles og sorteres.",
    "loadError": "Filtrene kunne ikke indlæses.",
    "loadErrorRetry": "Prøv igen",
    "tabs": {
      "switchToRaw": "Rå editor"
    },
    "warningRawSwitchTitle": "Skift til rå tilstand",
    "warningRawSwitchConfirm": "Skift",
    "warningRawSwitch": "Når du skifter til rå tilstand, kan scriptet ikke længere redigeres visuelt. Fortsæt?",
    "toast": {
      "saveError": "Kunne ikke gemme filtrene. Prøv igen.",
      "validateError": "Kunne ikke validere scriptet. Prøv igen.",

      "saved": "Regler gemt og aktiveret.",
      "deactivated": "Regler deaktiveret.",
      "valid": "Scriptet er gyldigt!",
      "networkError": "Der opstod en netværksfejl.",
      "autoReplyOn": "Autosvaret er slået til. Slå det fra under Autosvar, før filtrene sender deres eget."
    },
    "visual": {
      "newRule": "Ny regel",
      "noRules": "Ingen regler defineret.",
      "saveFilters": "Gem",
      "deleteRule": "Slet regel",
      "remove": "Fjern",
      "add": "Tilføj",
      "if": "HVIS",
      "all": "ALLE",
      "any": "MINDST ÉN",
      "ofTheFollowing": "af følgende betingelser er opfyldt",
      "then": "SÅ",
      "value": "Værdi",
      "ruleNumber": "Regel {number}",
      "conditionNumber": "Betingelse {number}",
      "actionNumber": "Handling {number}",
      "matchMode": "Betingelser, der skal opfyldes",
      "field": "Felt",
      "operator": "Sammenligning",
      "action": "Handling",
      "folder": "Mappe",
      "actions": {
        "fileinto": "Flyt til mappe",
        "discard": "Kassér (slet)",
        "redirect": "Omdiriger til e-mail",
        "stop": "Stop behandling af regler"
      },
      "fields": {
        "subject": "Emne",
        "from": "Fra",
        "to": "Til",
        "body": "Brødtekst",
        "size": "Størrelse",
        "emailAddress": "E-mailadresse"
      },
      "operators": {
        "contains": "Indeholder",
        "not_contains": "Indeholder ikke",
        "is": "Er præcis",
        "not_is": "Er ikke præcis",
        "over": "Over",
        "under": "Under"
      }
    },
    "raw": {
      "validate": "Validér",
      "save": "Gem",
      "script": "Filterscript"
    },
    "autoReply": {
      "title": "Autosvar",
      "description": "Svar automatisk dem, der skriver til dig, mens du er væk.",
      "enable": "Send autosvar",
      "stateActive": "Afsendere får et svar nu.",
      "stateActiveUntil": "Afsendere får et svar indtil {date}.",
      "stateScheduled": "Starter den {date}.",
      "stateFinished": "Slutdatoen er passeret, så ingen får svar.",
      "subject": "Emne",
      "subjectDesc": "Valgfrit. Er det tomt, vælger mailserveren et.",
      "subjectPlaceholder": "Ikke på kontoret",
      "message": "Besked",
      "messageDesc": "Det, som alle, der skriver til dig, modtager.",
      "messagePlaceholder": "Jeg er væk indtil den 15. og svarer, når jeg er tilbage.",
      "dates": "Datoer",
      "datesDesc": "Valgfrit. Lad en dato stå tom for at lade den ende være åben. En dag går fra midnat til midnat i din tidszone.",
      "startDate": "Startdato",
      "endDate": "Slutdato",
      "interval": "Svar samme afsender igen efter",
      "intervalDesc": "Den, der skriver flere gange i det tidsrum, får ét svar. Mailinglister og automatiske beskeder får aldrig et.",
      "days": {
        "one": "{count} dag",
        "other": "{count} dage"
      },
      "save": "Gem",
      "saved": "Autosvar gemt.",
      "turnedOff": "Autosvar slået fra.",
      "unsupported": "Denne mailserver tilbyder ikke automatiske svar.",
      "ownVacation": "Dine filtre sender allerede deres eget automatiske svar. Fjern det i den rå editor under Filtre for at oprette et her.",
      "errors": {
        "emptyMessage": "Skriv den besked, afsendere modtager, eller slå autosvaret fra.",
        "invalidWindow": "Startdatoen kan ikke ligge efter slutdatoen.",
        "loadError": "Autosvaret kunne ikke indlæses.",
        "saveError": "Autosvaret kunne ikke gemmes."
      }
    }
  }
};
