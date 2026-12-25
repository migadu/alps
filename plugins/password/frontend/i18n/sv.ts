export default {
    settings: {
        categories: {
            password: 'Lösenord'
        },
        password: {
            title: 'Lösenord',
            changePassword: 'Byt lösenord',
            changePasswordDesc: 'Byt lösenordet till ditt konto.',
            minimumLength: {
              one: 'Ditt nya lösenord måste ha minst {count} tecken.',
              other: 'Ditt nya lösenord måste ha minst {count} tecken.',
            },
            tooShortWithMinimum: {
              one: 'Ditt nya lösenord är för kort. Ange minst {count} tecken.',
              other: 'Ditt nya lösenord är för kort. Ange minst {count} tecken.',
            },
            tooShort: 'Ditt nya lösenord är för kort.',
            tooWeak: 'Ditt nya lösenord är för svagt. Välj ett starkare lösenord.',
            oldPassword: 'Nuvarande lösenord',
            newPassword: 'Nytt lösenord',
            confirmPassword: 'Bekräfta det nya lösenordet',
            updatePassword: 'Byt lösenord',
            changed: "Ditt lösenord har bytts.",
            changedSignInAgain: "Ditt lösenord har bytts. Logga in igen.",
            changedLinkedWarning: "Ditt lösenord har bytts. Vissa länkade konton kunde inte uppdateras.",
            changeFailed: "Lösenordet kunde inte bytas. Försök igen.",
            serviceUnavailable: "Det går inte att byta lösenord just nu. Försök igen senare.",
            tooManyAttempts: "För många försök. Försök igen senare.",
            fillAllFields: 'Fyll i alla fält.',
            passwordMismatch: 'De nya lösenorden är inte likadana.'
        }
    }
};
