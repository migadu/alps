export default {
    settings: {
        categories: {
            password: 'Adgangskode'
        },
        password: {
            title: 'Adgangskode',
            changePassword: 'Skift adgangskode',
            changePasswordDesc: 'Opdater adgangskoden til din konto.',
            minimumLength: {
              one: 'Din nye adgangskode skal være på mindst {count} tegn.',
              other: 'Din nye adgangskode skal være på mindst {count} tegn.',
            },
            tooShortWithMinimum: {
              one: 'Din nye adgangskode er for kort. Indtast mindst {count} tegn.',
              other: 'Din nye adgangskode er for kort. Indtast mindst {count} tegn.',
            },
            tooShort: 'Din nye adgangskode er for kort.',
            tooWeak: 'Din nye adgangskode er for svag. Vælg en stærkere adgangskode.',
            oldPassword: 'Nuværende adgangskode',
            newPassword: 'Ny adgangskode',
            confirmPassword: 'Bekræft ny adgangskode',
            updatePassword: 'Opdater adgangskode',
            changed: "Din adgangskode er ændret.",
            changedSignInAgain: "Din adgangskode er ændret. Log ind igen.",
            changedLinkedWarning: "Din adgangskode er ændret. Nogle tilknyttede konti kunne ikke opdateres.",
            changeFailed: "Adgangskoden kunne ikke ændres. Prøv igen.",
            serviceUnavailable: "Adgangskoder kan ikke ændres lige nu. Prøv igen senere.",
            tooManyAttempts: "For mange forsøg. Prøv igen senere.",
            fillAllFields: 'Udfyld alle felter.',
            passwordMismatch: 'De nye adgangskoder er ikke ens.'
        }
    }
};
