export default {
    "settings": {
        "categories": {
            "filters": "Filters",
            "autoReply": "Automatisch antwoord"
        }
    },
    "managesieve": {
        "title": "Filters",
        "description": "Voeg eigen regels toe voor hoe berichten worden verwerkt en opgeslagen.",
        "loadError": "De filters konden niet worden geladen.",
        "loadErrorRetry": "Opnieuw proberen",
        "tabs": {
            "switchToRaw": "Ruwe editor"
        },
        "warningRawSwitchTitle": "Overschakelen naar ruwe modus",
        "warningRawSwitchConfirm": "Overschakelen",
        "warningRawSwitch": "Overschakelen naar de ruwe modus betekent dat het script niet langer visueel kan worden bewerkt. Doorgaan?",
        "toast": {
            "saveError": "De filters konden niet worden opgeslagen. Probeer het opnieuw.",
            "validateError": "Het script kon niet worden gevalideerd. Probeer het opnieuw.",
            "saved": "Regels opgeslagen en geactiveerd.",
            "deactivated": "Regels gedeactiveerd.",
            "valid": "Het script is geldig!",
            "networkError": "Er is een netwerkfout opgetreden.",
            "autoReplyOn": "Het automatisch antwoord staat aan. Schakel het uit onder Automatisch Antwoord voordat de filters een eigen vakantiebericht versturen."
        },
        "visual": {
            "newRule": "Nieuwe regel",
            "noRules": "Er zijn geen regels gedefinieerd.",
            "saveFilters": "Opslaan",
            "deleteRule": "Regel verwijderen",
            "remove": "Verwijderen",
            "add": "Toevoegen",
            "if": "ALS",
            "all": "ALLE",
            "any": "EEN OF MEER",
            "ofTheFollowing": "van de volgende voorwaarden zijn waar",
            "then": "DAN",
            "value": "Waarde",
            "ruleNumber": "Regel {number}",
            "conditionNumber": "Voorwaarde {number}",
            "actionNumber": "Actie {number}",
            "matchMode": "Voorwaarden die moeten overeenkomen",
            "field": "Veld",
            "operator": "Vergelijking",
            "action": "Actie",
            "folder": "Map",
            "actions": {
                "fileinto": "Verplaatsen naar map",
                "discard": "Weggooien (verwijderen)",
                "redirect": "Doorsturen naar e-mail",
                "stop": "Stoppen met het controleren van regels"
            },
            "fields": {
                "subject": "Onderwerp",
                "from": "Van",
                "to": "Aan",
                "body": "Inhoud",
                "size": "Grootte",
                "emailAddress": "E-mailadres"
            },
            "operators": {
                "contains": "Bevat",
                "not_contains": "Bevat niet",
                "is": "Is precies",
                "not_is": "Is niet precies",
                "over": "Groter dan",
                "under": "Kleiner dan"
            }
        },
        "raw": {
            "validate": "Valideren",
            "save": "Opslaan",
            "script": "Filterscript"
        },
        "autoReply": {
            "title": "Automatisch antwoord",
            "description": "Antwoord automatisch op berichten van mensen die je mailen terwijl je weg bent.",
            "enable": "Een automatisch antwoord versturen",
            "stateActive": "Antwoorden aan afzenders worden nu verstuurd.",
            "stateActiveUntil": "Antwoorden aan afzenders worden verstuurd tot {date}.",
            "stateScheduled": "Gepland om te starten op {date}.",
            "stateFinished": "De einddatum is verstreken, dus er worden geen antwoorden meer verstuurd.",
            "subject": "Onderwerp",
            "subjectDesc": "Optioneel. Laat je dit leeg, dan kiest de mailserver er een.",
            "subjectPlaceholder": "Niet op kantoor",
            "message": "Bericht",
            "messageDesc": "Wat iedereen die je mailt ontvangt.",
            "messagePlaceholder": "Ik ben weg tot de 15e en reageer zodra ik terug ben.",
            "dates": "Datums",
            "datesDesc": "Optioneel. Laat een datum leeg om dat einde open te laten. Een dag loopt van middernacht tot middernacht in je tijdzone.",
            "startDate": "Startdatum",
            "endDate": "Einddatum",
            "interval": "Dezelfde afzender opnieuw beantwoorden na",
            "intervalDesc": "Wie binnen die tijd meerdere keren schrijft, krijgt één antwoord. Mailinglijsten en geautomatiseerde e-mail krijgen nooit een antwoord.",
            "days": {
                "one": "{count} dag",
                "other": "{count} dagen"
            },
            "save": "Opslaan",
            "saved": "Automatisch antwoord opgeslagen.",
            "turnedOff": "Automatisch antwoord uitgeschakeld.",
            "unsupported": "Deze mailserver biedt geen automatische antwoorden.",
            "ownVacation": "Je filters versturen al een eigen automatisch antwoord. Verwijder dat in de ruwe editor onder Filters om hier een antwoord in te stellen.",
            "errors": {
                "emptyMessage": "Schrijf het bericht dat afzenders ontvangen, of schakel het automatisch antwoord uit.",
                "invalidWindow": "De startdatum kan niet na de einddatum liggen.",
                "loadError": "Het automatisch antwoord kon niet worden geladen.",
                "saveError": "Het automatisch antwoord kon niet worden opgeslagen."
            }
        }
    }
};
