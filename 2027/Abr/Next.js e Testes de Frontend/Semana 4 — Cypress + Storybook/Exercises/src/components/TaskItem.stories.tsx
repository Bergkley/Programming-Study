import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { TaskItem } from './TaskItem';

const meta = {
  title: 'Components/TaskItem',
  component: TaskItem,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Exibe uma tarefa, sua data e seu estado. Permite alternar entre pendente/concluída e solicitar a exclusão pelo identificador.',
      },
    },
  },
  args: {
    onToggle: fn(),
    onDelete: fn(),
  },
} satisfies Meta<typeof TaskItem>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Pending: Story = {
  args: {
    task: {
      id: 'task-1',
      title: 'Document Cypress tests',
      completed: false,
      createdAt: new Date('2026-11-24T12:00:00'),
    },
  },
};

export const Completed: Story = {
  args: {
    task: {
      ...Pending.args!.task!,
      completed: true,
    },
  },
};
