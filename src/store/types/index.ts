export interface UserInfo {
  id?: string | number | null;
  role: string;
  email: string;
  fullName: string;
  image: string;
  projectName?:string
}
export interface AuthState {
  user: UserInfo;
  token: string;
  // Day the login is valid for (YYYY-MM-DD, from the login response).
  loginDate: string;
  isError: boolean;
  isLocked: boolean;
  isLoading: boolean;
  isSuccess: boolean;
  message: string;
}