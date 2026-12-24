import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { useMutation } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { pickRecoveryKey } from '../services/backup';

export default function AuthScreen() {
  const { start, restore } = useAuth();

  const showError = (error: any) => {
    Alert.alert(
      'Error',
      error.response?.data?.error ||
        error.message ||
        'Something went wrong. Please try again.'
    );
  };

  const startMutation = useMutation({ mutationFn: start, onError: showError });

  const restoreMutation = useMutation({
    mutationFn: async () => {
      const recoveryKey = await pickRecoveryKey();
      if (recoveryKey) {
        await restore(recoveryKey);
      }
    },
    onError: showError,
  });

  const isPending = startMutation.isPending || restoreMutation.isPending;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Watcha Bringin</Text>
      <Text style={styles.subtitle}>
        Plan a potluck in seconds. No sign-up needed.
      </Text>

      <TouchableOpacity
        style={[styles.button, isPending && styles.buttonDisabled]}
        onPress={() => startMutation.mutate()}
        disabled={isPending}
      >
        <Text style={styles.buttonText}>
          {startMutation.isPending ? 'Getting ready...' : 'Get Started'}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.restoreButton}
        onPress={() => restoreMutation.mutate()}
        disabled={isPending}
      >
        <Text style={styles.restoreText}>
          {restoreMutation.isPending ? 'Restoring...' : 'Restore from a backup'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
    backgroundColor: '#fff',
  },
  title: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 18,
    color: '#666',
    marginBottom: 40,
    textAlign: 'center',
  },
  button: {
    backgroundColor: '#4CAF50',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  restoreButton: {
    marginTop: 12,
    padding: 12,
    alignItems: 'center',
  },
  restoreText: {
    color: '#4CAF50',
    fontSize: 16,
  },
});
