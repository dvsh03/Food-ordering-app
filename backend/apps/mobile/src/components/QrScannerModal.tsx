import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  BarcodeScanningResult,
  CameraView,
  useCameraPermissions,
} from 'expo-camera';
import { SafeAreaView } from 'react-native-safe-area-context';
import { extractQrToken } from '../lib/api';
import { ActionButton, COLORS } from './UiPrimitives';

interface QrScannerModalProps {
  visible: boolean;
  onClose: () => void;
  onTokenScanned: (token: string) => void;
}

export function QrScannerModal({
  visible,
  onClose,
  onTokenScanned,
}: QrScannerModalProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanError, setScanError] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const lockRef = useRef(false);

  useEffect(() => {
    if (visible) {
      lockRef.current = false;
      setPaused(false);
      setScanError(null);
    }
  }, [visible]);

  const handleBarcodeScanned = (result: BarcodeScanningResult) => {
    if (lockRef.current || paused) return;
    lockRef.current = true;
    const token = extractQrToken(result.data || '');
    if (token) {
      setPaused(true);
      onTokenScanned(token);
      return;
    }

    setPaused(true);
    setScanError(
      'This QR code does not contain a valid table link (/t/<token>). Please scan a DineFlow table standee QR.'
    );
  };

  const resetScanner = () => {
    lockRef.current = false;
    setScanError(null);
    setPaused(false);
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Scan Table QR</Text>
            <Text style={styles.subtitle}>
              Point your camera at the QR standee on your table
            </Text>
          </View>
          <ActionButton
            label="Close"
            variant="secondary"
            onPress={onClose}
            style={styles.closeBtn}
          />
        </View>

        {!permission ? (
          <View style={styles.centerBox}>
            <Text style={styles.infoText}>Checking camera permission...</Text>
          </View>
        ) : !permission.granted ? (
          <View style={styles.centerBox}>
            <Text style={styles.permTitle}>Camera Permission Required</Text>
            <Text style={styles.infoText}>
              Allow camera access to scan table QR codes automatically, or close this screen and enter the table token manually.
            </Text>
            <ActionButton
              label="Grant Camera Access"
              onPress={() => {
                void requestPermission();
              }}
              style={styles.fullBtn}
            />
            <ActionButton
              label="Enter Table Code Manually"
              variant="secondary"
              onPress={onClose}
              style={styles.fullBtn}
            />
          </View>
        ) : (
          <View style={styles.cameraWrap}>
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={paused ? undefined : handleBarcodeScanned}
            />

            <View style={[StyleSheet.absoluteFill, styles.overlay]}>
              <View style={styles.reticle} />
              <Text style={styles.overlayHint}>
                Align QR code inside the amber frame
              </Text>
            </View>

            {scanError ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorText}>{scanError}</Text>
                <ActionButton label="Scan Again" onPress={resetScanner} />
              </View>
            ) : null}
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0c0a09',
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#1c1917',
    borderBottomWidth: 1,
    borderBottomColor: '#292524',
  },
  title: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '700',
  },
  subtitle: {
    color: '#a8a29e',
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    minHeight: 38,
    paddingHorizontal: 12,
  },
  centerBox: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    gap: 14,
  },
  permTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  infoText: {
    color: '#d6d3d1',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  fullBtn: {
    width: '100%',
  },
  cameraWrap: {
    flex: 1,
    position: 'relative',
  },
  overlay: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.28)',
    gap: 18,
  },
  reticle: {
    width: 230,
    height: 230,
    borderRadius: 20,
    borderWidth: 3,
    borderColor: COLORS.amber,
    backgroundColor: 'transparent',
  },
  overlayHint: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
    backgroundColor: 'rgba(28, 25, 23, 0.78)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
  },
  errorBanner: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 24,
    backgroundColor: '#1c1917',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#f43f5e',
    padding: 16,
    gap: 12,
  },
  errorText: {
    color: '#fecdd3',
    fontSize: 13,
    lineHeight: 18,
  },
});
