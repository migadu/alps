export default {
    settings: {
        categories: {
            password: 'Password'
        },
        password: {
            title: 'Password',
            changePassword: 'Change Password',
            changePasswordDesc: 'Update your account password.',
            minimumLength: {
              one: 'Your new password must be at least {count} character long.',
              other: 'Your new password must be at least {count} characters long.',
            },
            tooShortWithMinimum: {
              one: 'Your new password is too short. Enter at least {count} character.',
              other: 'Your new password is too short. Enter at least {count} characters.',
            },
            tooShort: 'Your new password is too short.',
            tooWeak: 'Your new password is too weak. Choose a stronger password.',
            oldPassword: 'Current Password',
            newPassword: 'New Password',
            confirmPassword: 'Confirm New Password',
            updatePassword: 'Update Password',
            changed: "Your password has been changed.",
            changedSignInAgain: "Your password has been changed. Please sign in again.",
            changedLinkedWarning: "Your password has been changed. Some linked accounts could not be updated.",
            changeFailed: "Could not change your password. Please try again.",
            serviceUnavailable: "Password changes are temporarily unavailable. Please try again later.",
            tooManyAttempts: "Too many attempts. Please try again later.",
            fillAllFields: 'Please fill in all fields.',
            passwordMismatch: 'New passwords do not match.'
        }
    }
};
