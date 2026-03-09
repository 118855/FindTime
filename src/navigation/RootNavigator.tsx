import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { RootStackParamList } from './types';
import { Colors } from '../utils/theme';

import HomeScreen from '../screens/HomeScreen';
import CreateCoordinationScreen from '../screens/CreateCoordinationScreen';
import AvailabilityScreen from '../screens/AvailabilityScreen';
import AgentScreen from '../screens/AgentScreen';
import ConfirmationScreen from '../screens/ConfirmationScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName="Home"
        screenOptions={{
          headerStyle: { backgroundColor: Colors.surface },
          headerTintColor: Colors.primary,
          headerTitleStyle: { fontWeight: '700', color: Colors.text },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: Colors.background },
        }}
      >
        <Stack.Screen
          name="Home"
          component={HomeScreen}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="CreateCoordination"
          component={CreateCoordinationScreen}
          options={{ title: 'New Meeting', presentation: 'modal' }}
        />
        <Stack.Screen
          name="Availability"
          component={AvailabilityScreen}
          options={{ title: 'Availability' }}
        />
        <Stack.Screen
          name="Agent"
          component={AgentScreen}
          options={{
            title: 'AI Suggestions',
            gestureEnabled: false, // prevent swipe-back during streaming
          }}
        />
        <Stack.Screen
          name="Confirmation"
          component={ConfirmationScreen}
          options={{ title: 'Confirmed ✓', headerBackVisible: false }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}