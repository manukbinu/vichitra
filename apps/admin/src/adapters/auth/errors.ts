/**
 * Turn Cognito error names into sentences the owner can act on. Kept apart from
 * cognito.ts so screens can use it without pulling Amplify into the main bundle.
 */
export function friendlyAuthError(e: unknown): string {
  const name = (e as { name?: string })?.name ?? '';
  const message = (e as { message?: string })?.message ?? String(e);
  switch (name) {
    case 'NotAuthorizedException':
      return /expired/i.test(message)
        ? 'Your temporary password has expired. Ask your developer to send a new invitation.'
        : 'Wrong email or password. Please try again.';
    case 'UserNotFoundException':
      return 'Wrong email or password. Please try again.';
    case 'CodeMismatchException':
    case 'EnableSoftwareTokenMFAException':
      return "That code didn't work. Check the newest 6-digit code in your authenticator app.";
    case 'ExpiredCodeException':
      return 'That code has expired. Please request a new one.';
    case 'LimitExceededException':
    case 'TooManyRequestsException':
    case 'TooManyFailedAttemptsException':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'InvalidPasswordException':
      return `That password is not allowed: ${message.replace(/^.*?:\s*/, '')}`;
    case 'PasswordResetRequiredException':
      return 'You need to reset your password. Use "Forgot password?" below.';
    case 'NetworkError':
      return 'No internet connection. Please check your connection and try again.';
    default:
      return message || 'Something went wrong. Please try again.';
  }
}
