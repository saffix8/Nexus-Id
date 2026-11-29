/**
 * @format
 */
// Must be first: provides crypto.getRandomValues (CSPRNG) for AES-GCM IVs and keys.
import 'react-native-get-random-values';
import { AppRegistry } from 'react-native';
import App from './App';
import { name as appName } from './app.json';
import { registerBackgroundHandler } from './src/services/notification.service';

// FCM background handler must be registered outside React, before the app (FR-018, FR-019).
registerBackgroundHandler();

AppRegistry.registerComponent(appName, () => App);
