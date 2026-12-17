// Runtime configuration. Empty for now: the game runs fully offline.
// In the AWS phase these get filled in (Cognito user pool + API Gateway/Lambda URL).
window.GLOW_CONFIG = {
  apiBaseUrl: '',
  cognito: {
    region: '',
    userPoolId: '',
    clientId: '',
  },
};
