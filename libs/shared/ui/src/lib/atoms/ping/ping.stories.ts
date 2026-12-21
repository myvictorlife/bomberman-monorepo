import type { Meta, StoryObj } from '@storybook/angular';
import { PingComponent } from './ping';

const meta: Meta<PingComponent> = {
  title: 'Atoms/Ping',
  component: PingComponent,
  args: { ms: 42 },
};
export default meta;

export const Good: StoryObj<PingComponent> = {};
export const Fair: StoryObj<PingComponent> = { args: { ms: 120 } };
export const Poor: StoryObj<PingComponent> = { args: { ms: 310 } };
