import React from 'react';
import { ActivityIndicator, View, StyleSheet } from 'react-native';
import { DbProvider, useDbReady } from './src/app/DbProvider';
import { RootNavigator } from './src/navigation/RootNavigator';
import { Colors } from './src/utils/theme';
import 'react-native-get-random-values';

function AppContent() {
  const isReady = useDbReady();

  if (!isReady) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  return <RootNavigator />;
}

export default function App() {
  return (
    <DbProvider>
      <AppContent />
    </DbProvider>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.background,
  },
});