export type RootStackParamList = {
  Home: undefined;
  CreateCoordination: undefined;
  Availability: { coordinationId: string };
  Agent: { coordinationId: string };
  Confirmation: { coordinationId: string; optionId: string };
};
