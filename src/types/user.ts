export interface Host {
  name: string;
  avatarUrl: string;
  isPro: boolean;
}

export type UserProfile = Host & {
  email: string;

};

export type AuthInfo = UserProfile & {token: string};
export interface Credentials {email: string; password: string}
