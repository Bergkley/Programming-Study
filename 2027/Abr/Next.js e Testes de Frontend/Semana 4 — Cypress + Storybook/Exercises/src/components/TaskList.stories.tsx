import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { TaskList } from './TaskList';

const tasks = [
  {
    id: 'task-1',
    title: 'Create component stories',
    completed: true,
    createdAt: new Date('2026-11-23T10:00:00'),
  },
  {
    id: 'task-2',
    title: 'Run Cypress tests',
    completed: false,
    createdAt: new Date('2026-11-24T10:00:00'),
  },
];

const meta = {
  title: 'Components/TaskList',
  component: TaskList,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Agrupa as tarefas e calcula automaticamente totais, pendências, concluídas e percentual de progresso. Também apresenta um estado vazio.',
      },
    },
  },
  args: {
    onToggleTask: fn(),
    onDeleteTask: fn(),
  },
} satisfies Meta<typeof TaskList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  args: { tasks: [] },
};

export const WithTasks: Story = {
  args: { tasks },
};

export const AllCompleted: Story = {
  args: {
    tasks: tasks.map((task) => ({ ...task, completed: true })),
  },
};
