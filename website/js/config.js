// Runtime configuration, from `terraform output` in infrastructure/terraform/environment/dev.
// None of these values are secrets.
window.GLOW_CONFIG = {
  apiBaseUrl: 'https://mqzzqh0hxh.execute-api.us-east-1.amazonaws.com',
  cognito: {
    region: 'us-east-1',
    userPoolId: 'us-east-1_AFlGGUwvJ',
    clientId: '69tesv0a22la4k36eqs6din003',
    loginDomain: 'https://glow-maze-dev-d3ygo0zdmwrwm.auth.us-east-1.amazoncognito.com',
  },
};
