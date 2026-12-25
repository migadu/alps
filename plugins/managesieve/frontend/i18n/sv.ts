export default {
  "settings": {
    "categories": {
      "filters": "Filter",
      "autoReply": "Autosvar"
    }
  },
  "managesieve": {
    "title": "Filter",
    "description": "Lägg till egna regler för hur meddelanden behandlas och sorteras.",
    "loadError": "Filtren kunde inte läsas in.",
    "loadErrorRetry": "Försök igen",
    "tabs": {
      "switchToRaw": "Redigera som kod"
    },
    "warningRawSwitchTitle": "Byt till kodläge",
    "warningRawSwitchConfirm": "Byt",
    "warningRawSwitch": "I kodläget går skriptet inte längre att redigera visuellt. Vill du fortsätta?",
    "toast": {
      "saveError": "Filtren kunde inte sparas. Försök igen.",
      "validateError": "Skriptet kunde inte kontrolleras. Försök igen.",

      "saved": "Reglerna har sparats och aktiverats.",
      "deactivated": "Reglerna har inaktiverats.",
      "valid": "Skriptet är giltigt!",
      "networkError": "Ett nätverksfel uppstod.",
      "autoReplyOn": "Autosvaret är på. Stäng av det under Autosvar innan filtren skickar ett eget frånvarosvar."
    },
    "visual": {
      "newRule": "Ny regel",
      "noRules": "Inga regler.",
      "saveFilters": "Spara",
      "deleteRule": "Radera regeln",
      "remove": "Ta bort",
      "add": "Lägg till",
      "if": "OM",
      "all": "ALLA",
      "any": "NÅGOT",
      "ofTheFollowing": "av följande villkor stämmer",
      "then": "GÖR",
      "value": "Värde",
      "ruleNumber": "Regel {number}",
      "conditionNumber": "Villkor {number}",
      "actionNumber": "Åtgärd {number}",
      "matchMode": "Villkor som ska stämma",
      "field": "Fält",
      "operator": "Jämförelse",
      "action": "Åtgärd",
      "folder": "Mapp",
      "actions": {
        "fileinto": "Flytta till mapp",
        "discard": "Kasta (radera)",
        "redirect": "Skicka vidare till adress",
        "stop": "Sluta gå igenom regler"
      },
      "fields": {
        "subject": "Ämne",
        "from": "Från",
        "to": "Till",
        "body": "Innehåll",
        "size": "Storlek",
        "emailAddress": "E-postadress"
      },
      "operators": {
        "contains": "Innehåller",
        "not_contains": "Innehåller inte",
        "is": "Är exakt",
        "not_is": "Är inte exakt",
        "over": "Över",
        "under": "Under"
      }
    },
    "raw": {
      "validate": "Kontrollera",
      "save": "Spara",
      "script": "Filterskript"
    },
    "autoReply": {
      "title": "Autosvar",
      "description": "Svara automatiskt den som skriver till dig medan du är borta.",
      "enable": "Skicka autosvar",
      "stateActive": "Avsändare får svar nu.",
      "stateActiveUntil": "Avsändare får svar till och med {date}.",
      "stateScheduled": "Börjar gälla {date}.",
      "stateFinished": "Slutdatumet har passerat, så ingen får något svar.",
      "subject": "Ämne",
      "subjectDesc": "Valfritt. Lämnas det tomt väljer e-postservern ett.",
      "subjectPlaceholder": "Frånvarande",
      "message": "Meddelande",
      "messageDesc": "Det här får alla som skriver till dig.",
      "messagePlaceholder": "Jag är borta till den 15:e och svarar när jag är tillbaka.",
      "dates": "Datum",
      "datesDesc": "Valfritt. Lämna ett datum tomt om autosvaret ska gälla tills vidare åt det hållet. En dag räknas från midnatt till midnatt i din tidszon.",
      "startDate": "Startdatum",
      "endDate": "Slutdatum",
      "interval": "Svara samma avsändare igen efter",
      "intervalDesc": "Den som skriver flera gånger under den tiden får ett svar. Sändlistor och automatisk e-post får aldrig något.",
      "days": {
        "one": "{count} dag",
        "other": "{count} dagar"
      },
      "save": "Spara",
      "saved": "Autosvaret har sparats.",
      "turnedOff": "Autosvaret har stängts av.",
      "unsupported": "E-postservern har inte stöd för autosvar.",
      "ownVacation": "Dina filter skickar redan ett eget autosvar. Ta bort det i kodläget under Filter för att ställa in ett här.",
      "errors": {
        "emptyMessage": "Skriv meddelandet som avsändarna ska få, eller stäng av autosvaret.",
        "invalidWindow": "Startdatumet kan inte vara efter slutdatumet.",
        "loadError": "Autosvaret kunde inte läsas in.",
        "saveError": "Autosvaret kunde inte sparas."
      }
    }
  }
};
