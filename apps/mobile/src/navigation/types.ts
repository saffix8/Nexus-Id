// Authored by Hussain Abdullah
import type { NavigatorScreenParams } from '@react-navigation/native';
import type { CredentialType } from '@nexusid/types';
import type { AttributeCategory } from '../services/issuer.service';

export type TabParamList = {
  Wallet: undefined;
  History: undefined;
  Profile: undefined;
};

export type RootStackParamList = {
  SignIn: undefined;
  /** FR-037 account recovery on a new phone. */
  Recover: undefined;
  Lock: undefined;
  Tabs: NavigatorScreenParams<TabParamList> | undefined;
  CredentialDetail: { credentialId: string };
  AddCredential: { category?: CredentialType } | undefined;
  /** SCR-005 update mode / SCR-006 edit (FR-008, FR-009); reissueId opens FR-014 directly. */
  ProfileDetails: { category: AttributeCategory; reissueId?: string };
  Scan: undefined;
  Request: { requestId: string };
  Proof: { requestId: string; credentialId: string };
};

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
