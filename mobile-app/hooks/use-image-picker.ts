import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { appAlert } from '@/services/appAlert';
import { t } from '@/i18n';

const MAX_BASE64_LENGTH = 120000;
const WEB_DEFAULT_MAX_DIM = 320;
const WEB_FALLBACK_MAX_DIM = 224;
const WEB_PICKER_QUALITY = 0.65;
const NATIVE_PICKER_QUALITY = 0.45;

/**
 * Web ortamında görseli max 320px boyutuna ölçekleyip
 * kademeli JPEG kalite düşürme ile kompakt Base64 (< 120 KB) üretir.
 * Geçici blob: URI'lerin veya büyük Base64 verilerin Firestore'a yazılmasını önler.
 */
function resizeImageOnWeb(
  uri: string,
  maxDim = WEB_DEFAULT_MAX_DIM,
  quality = WEB_PICKER_QUALITY
): Promise<string | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return resolve(null);
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const srcWidth = img.width;
        const srcHeight = img.height;

        if (!srcWidth || !srcHeight) {
          appAlert.alert(t('common.error'), t('imagePicker.readError'));
          return resolve(null);
        }

        const renderWithDim = (targetDim: number, qualities: number[]): string | null => {
          let width = srcWidth;
          let height = srcHeight;
          if (width > height) {
            if (width > targetDim) {
              height = Math.round((height * targetDim) / width);
              width = targetDim;
            }
          } else {
            if (height > targetDim) {
              width = Math.round((width * targetDim) / height);
              height = targetDim;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, width);
          canvas.height = Math.max(1, height);
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            appAlert.alert(t('common.error'), t('imagePicker.processError'));
            return null;
          }
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

          for (const q of qualities) {
            const candidate = canvas.toDataURL('image/jpeg', q);
            if (!candidate || candidate === 'data:,' || !candidate.startsWith('data:image/')) {
              appAlert.alert(t('common.error'), t('imagePicker.convertError'));
              return null;
            }
            if (candidate.length <= MAX_BASE64_LENGTH) {
              return candidate;
            }
          }
          return '';
        };

        const primaryQualities = Array.from(
          new Set([quality, 0.55, 0.45, 0.35].filter((q) => q > 0 && q <= 1))
        ).sort((a, b) => b - a);

        let dataUrl = renderWithDim(maxDim, primaryQualities);
        if (dataUrl === null) {
          return resolve(null);
        }
        if (!dataUrl) {
          dataUrl = renderWithDim(Math.min(maxDim, WEB_FALLBACK_MAX_DIM), [0.55, 0.42, 0.32, 0.25]);
          if (dataUrl === null) {
            return resolve(null);
          }
        }
        if (!dataUrl || dataUrl.length > MAX_BASE64_LENGTH) {
          appAlert.alert(t('imagePicker.tooLargeTitle'), t('imagePicker.tooLargeMsg'));
          return resolve(null);
        }
        resolve(dataUrl);
      } catch (err) {
        console.warn('Web canvas resize failed:', err);
        appAlert.alert(t('common.error'), t('imagePicker.processingFailed'));
        resolve(null);
      }
    };
    img.onerror = (err) => {
      console.warn('Web image load failed for resize:', err);
      appAlert.alert(t('common.error'), t('imagePicker.loadFailed'));
      resolve(null);
    };
    img.src = uri;
  });
}

export function useImagePicker() {
  const pickImage = async (): Promise<string | null> => {
    try {
      if (Platform.OS !== 'web') {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') {
          appAlert.alert(t('imagePicker.permissionTitle'), t('imagePicker.galleryPermissionMsg'));
          return null;
        }
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: Platform.OS !== 'web',
        aspect: [1, 1],
        quality: Platform.OS === 'web' ? WEB_PICKER_QUALITY : NATIVE_PICKER_QUALITY,
        base64: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];

        // Web ortamı: Canvas ile max 320px boyutunda kademeli sıkıştırılmış kompakt Base64 üret
        if (Platform.OS === 'web') {
          const sourceUri = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri;
          return await resizeImageOnWeb(sourceUri, WEB_DEFAULT_MAX_DIM, WEB_PICKER_QUALITY);
        }

        // Native ortam: Firestore 1MB doc sınırı koruması ve yerel file:// sızıntı engeli
        if (asset.base64) {
          const dataUrl = `data:image/jpeg;base64,${asset.base64}`;
          if (dataUrl.length > MAX_BASE64_LENGTH) {
            appAlert.alert(t('imagePicker.tooLargeTitle'), t('imagePicker.tooLargeCropMsg'));
            return null;
          }
          return dataUrl;
        }

        appAlert.alert(t('common.error'), t('imagePicker.dataReadError'));
        return null;
      }
      return null;
    } catch (e) {
      console.log('Image picker error:', e);
      appAlert.alert(t('common.error'), t('imagePicker.pickError'));
      return null;
    }
  };

  const takePhoto = async (): Promise<string | null> => {
    try {
      if (Platform.OS === 'web') {
        return pickImage();
      }

      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        appAlert.alert(t('imagePicker.permissionTitle'), t('imagePicker.cameraPermissionMsg'));
        return null;
      }

      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: NATIVE_PICKER_QUALITY,
        base64: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        if (asset.base64) {
          const dataUrl = `data:image/jpeg;base64,${asset.base64}`;
          if (dataUrl.length > MAX_BASE64_LENGTH) {
            appAlert.alert(t('imagePicker.tooLargeTitle'), t('imagePicker.tooLargeCropMsg'));
            return null;
          }
          return dataUrl;
        }
        appAlert.alert(t('common.error'), t('imagePicker.photoDataReadError'));
        return null;
      }
      return null;
    } catch (e) {
      console.log('Camera error:', e);
      appAlert.alert(t('common.error'), t('imagePicker.cameraError'));
      return null;
    }
  };

  const promptPicker = (): Promise<string | null> => {
    if (Platform.OS === 'web') {
      return pickImage();
    }

    return new Promise((resolve) => {
      appAlert.alert(
        t('imagePicker.selectTitle'),
        t('imagePicker.selectMethod'),
        [
          {
            text: t('imagePicker.fromGallery'),
            onPress: async () => {
              const uri = await pickImage();
              resolve(uri);
            },
          },
          {
            text: t('imagePicker.takePhoto'),
            onPress: async () => {
              const uri = await takePhoto();
              resolve(uri);
            },
          },
          {
            text: t('common.cancel'),
            style: 'cancel',
            onPress: () => resolve(null),
          },
        ],
        {
          cancelable: true,
          onDismiss: () => resolve(null),
        }
      );
    });
  };

  return { pickImage, takePhoto, promptPicker };
}
