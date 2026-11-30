import { NativeModules, Platform } from 'react-native';

export interface MobileHostStatus {
  running: boolean;
  localUrl: string;
  loopbackUrl?: string;
  hasBundledCloudflared?: boolean;
  tunnelUrl: string | null;
}

interface MobileHostNativeModule {
  startHostServer(port: number): Promise<MobileHostStatus>;
  getHostStatus(): Promise<MobileHostStatus>;
  stopHostServer(): Promise<boolean>;
}

const nativeHost = NativeModules.MobileRoomServerModule as
  | MobileHostNativeModule
  | undefined;

export async function startMobileHostServer(port = 8787): Promise<MobileHostStatus> {
  if (Platform.OS !== 'android' || !nativeHost) {
    throw new Error('Mobile Host Server is only supported on Android.');
  }
  return nativeHost.startHostServer(port);
}

export async function getMobileHostStatus(): Promise<MobileHostStatus | null> {
  if (Platform.OS !== 'android' || !nativeHost) {
    return null;
  }
  return nativeHost.getHostStatus();
}

export async function stopMobileHostServer(): Promise<boolean> {
  if (Platform.OS !== 'android' || !nativeHost) {
    return false;
  }
  return nativeHost.stopHostServer();
}

