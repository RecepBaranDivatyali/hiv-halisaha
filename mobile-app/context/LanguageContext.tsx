import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  detectDeviceLanguage,
  getCurrentLanguage,
  LANG_STORAGE_KEY,
  setCurrentLanguage,
  subscribeLanguageChange,
  SupportedLanguage,
  t as translateKey,
  translateDynamic as translateDynamicKey,
  TranslationKey,
} from '@/i18n';

export interface LanguageContextType {
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => Promise<void>;
  t: (
    key: TranslationKey,
    params?: Record<string, string | number | undefined | null>
  ) => string;
  translateDynamic: (
    key?: string | null,
    params?: Record<string, string | number | undefined | null>,
    fallback?: string
  ) => string;
  isReady: boolean;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<SupportedLanguage>(() => getCurrentLanguage());
  const [isReady, setIsReady] = useState<boolean>(false);

  useEffect(() => {
    const unsubscribe = subscribeLanguageChange((nextLang) => {
      setLanguageState(nextLang);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    let active = true;

    const initLanguage = async () => {
      let resolved: SupportedLanguage = 'en';
      try {
        if (typeof window !== 'undefined' || Platform.OS !== 'web') {
          const saved = await AsyncStorage.getItem(LANG_STORAGE_KEY);
          if (saved === 'en' || saved === 'tr') {
            resolved = saved;
          } else {
            resolved = detectDeviceLanguage();
          }
        }
      } catch (err) {
        console.warn('Error loading language preference:', err);
        resolved = detectDeviceLanguage();
      }

      if (!active) return;
      setCurrentLanguage(resolved);
      setLanguageState(resolved);
      setIsReady(true);
    };

    initLanguage();

    return () => {
      active = false;
    };
  }, []);

  const setLanguage = useCallback(async (lang: SupportedLanguage) => {
    const nextLang: SupportedLanguage = lang === 'tr' ? 'tr' : 'en';
    setCurrentLanguage(nextLang);
    setLanguageState(nextLang);

    try {
      if (typeof window !== 'undefined' || Platform.OS !== 'web') {
        await AsyncStorage.setItem(LANG_STORAGE_KEY, nextLang);
      }
    } catch (err) {
      console.warn('Error persisting language preference:', err);
    }
  }, []);

  const t = useCallback(
    (
      key: TranslationKey,
      params?: Record<string, string | number | undefined | null>
    ): string => {
      void language;
      return translateKey(key, params);
    },
    [language]
  );

  const translateDynamic = useCallback(
    (
      key?: string | null,
      params?: Record<string, string | number | undefined | null>,
      fallback?: string
    ): string => {
      void language;
      return translateDynamicKey(key, params, fallback);
    },
    [language]
  );

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        t,
        translateDynamic,
        isReady,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export function useTranslation(): LanguageContextType {
  const context = useContext(LanguageContext);
  if (!context) {
    return {
      language: getCurrentLanguage(),
      setLanguage: async (lang: SupportedLanguage) => {
        setCurrentLanguage(lang);
      },
      t: translateKey,
      translateDynamic: translateDynamicKey,
      isReady: true,
    };
  }
  return context;
}

export const useLanguage = useTranslation;
