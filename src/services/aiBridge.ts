import Clipboard from '@react-native-clipboard/clipboard';
import { DeviceEventEmitter, NativeModules, Platform, Share } from 'react-native';
import type { AiProvider } from '../types';

interface AiIntentNativeModule {
  isAppInstalled(packageName: string): Promise<boolean>;
  sendTextToApp(packageName: string, text: string): Promise<boolean>;
  getInitialSharedText(): Promise<string | null>;
}

const nativeModule = NativeModules.AiIntentModule as AiIntentNativeModule | undefined;

export const AI_PROVIDER_PACKAGES: Record<AiProvider, string | null> = {
  chatgpt: 'com.openai.chatgpt',
  gemini: 'com.google.android.apps.bard',
  other: null,
};

export const AI_PROVIDER_LABELS: Record<AiProvider, string> = {
  chatgpt: 'ChatGPT',
  gemini: 'Gemini',
  other: 'Other AI App',
};

export function copyToClipboard(text: string): void {
  Clipboard.setString(text);
}

export async function readFromClipboard(): Promise<string> {
  return Clipboard.getString();
}

export async function isAiAppInstalled(provider: AiProvider): Promise<boolean> {
  const pkg = AI_PROVIDER_PACKAGES[provider];
  if (!pkg || Platform.OS !== 'android' || !nativeModule) {
    return false;
  }
  try {
    return await nativeModule.isAppInstalled(pkg);
  } catch {
    return false;
  }
}

export async function sendPromptToAiProvider(
  provider: AiProvider,
  prompt: string
): Promise<{ method: 'direct_intent' | 'sharesheet' | 'clipboard_only' }> {
  copyToClipboard(prompt);

  const pkg = AI_PROVIDER_PACKAGES[provider];
  if (Platform.OS === 'android' && pkg && nativeModule) {
    try {
      const installed = await nativeModule.isAppInstalled(pkg);
      if (installed) {
        const sent = await nativeModule.sendTextToApp(pkg, prompt);
        if (sent) {
          return { method: 'direct_intent' };
        }
      }
    } catch {
      // Fall through to Sharesheet
    }
  }

  try {
    await Share.share({
      message: prompt,
      title: `Send prompt to ${AI_PROVIDER_LABELS[provider]}`,
    });
    return { method: 'sharesheet' };
  } catch {
    return { method: 'clipboard_only' };
  }
}

export async function getInitialSharedText(): Promise<string | null> {
  if (Platform.OS !== 'android' || !nativeModule) {
    return null;
  }
  try {
    return await nativeModule.getInitialSharedText();
  } catch {
    return null;
  }
}

export function subscribeToSharedText(callback: (text: string) => void): () => void {
  const sub = DeviceEventEmitter.addListener('onSharedTextReceived', (text: string) => {
    if (typeof text === 'string' && text.trim().length > 0) {
      callback(text);
    }
  });
  return () => sub.remove();
}

