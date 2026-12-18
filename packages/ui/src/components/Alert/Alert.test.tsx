import { composeStories } from '@storybook/react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { axe } from '../../../test/axe';
import { Alert } from './Alert';
import * as stories from './Alert.stories';

const { Info, Success, Warning, Danger, WithHeading, Dismissible, Announced, InSpanish } =
  composeStories(stories);

describe('Alert', () => {
  it.each([
    ['Info', Info],
    ['Success', Success],
    ['Warning', Warning],
    ['Danger', Danger],
    ['WithHeading', WithHeading],
    ['Dismissible', Dismissible],
    ['Announced', Announced],
    ['InSpanish', InSpanish],
  ])('%s has no axe violations', async (_name, Story) => {
    const { container } = render(<Story />);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('is not a live region by default, so an alert present at first paint cannot announce late', () => {
    render(<Danger />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByTestId('alert')).not.toHaveAttribute('aria-live');
  });

  it('becomes an assertive live region when a danger alert opts in', () => {
    render(<Announced />);
    expect(screen.getByRole('alert')).toHaveTextContent('Saving failed.');
  });

  it('becomes a polite live region when a non-danger alert opts in', () => {
    render(
      <Alert tone="success" announce>
        Saved.
      </Alert>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Saved.');
  });

  it.each([
    ['info', 'Information'],
    ['success', 'Success'],
    ['warning', 'Warning'],
    ['danger', 'Error'],
  ] as const)('names the %s tone in text, so colour is never the only signal', (tone, word) => {
    render(<Alert tone={tone}>Body copy.</Alert>);
    expect(screen.getByText(word)).toBeInTheDocument();
  });

  it('says the tone in the labels it is given, and not in the English words', () => {
    render(
      <Alert tone="warning" toneLabels={{ warning: 'Advertencia' }}>
        Cuerpo.
      </Alert>,
    );
    expect(screen.getByText('Advertencia')).toBeInTheDocument();
    expect(screen.queryByText('Warning')).not.toBeInTheDocument();
  });

  it('keeps the English word for a tone the labels leave out, or give as undefined', () => {
    const { rerender } = render(
      <Alert tone="danger" toneLabels={{ warning: 'Advertencia' }}>
        Body copy.
      </Alert>,
    );
    expect(screen.getByText('Error')).toBeInTheDocument();
    rerender(
      <Alert tone="danger" toneLabels={{ danger: undefined }}>
        Body copy.
      </Alert>,
    );
    expect(screen.getByText('Error')).toBeInTheDocument();
  });

  it('reads the given word as part of the alert for assistive technology', () => {
    render(
      <Alert tone="success" toneLabels={{ success: 'Listo' }} announce>
        Guardado.
      </Alert>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Listo');
    expect(screen.getByRole('status')).not.toHaveTextContent('Success');
  });

  it('renders the heading above the body', () => {
    render(<WithHeading />);
    expect(screen.getByRole('heading', { name: 'Remote unavailable' })).toBeInTheDocument();
  });

  it('renders the heading as an h3 by default', () => {
    render(<Alert heading="Remote unavailable">Body copy.</Alert>);
    expect(
      screen.getByRole('heading', { level: 3, name: 'Remote unavailable' }),
    ).toBeInTheDocument();
  });

  it('renders the heading at the requested level', () => {
    render(
      <Alert heading="Remote unavailable" headingLevel={2}>
        Body copy.
      </Alert>,
    );
    expect(
      screen.getByRole('heading', { level: 2, name: 'Remote unavailable' }),
    ).toBeInTheDocument();
  });

  it("renders the heading as an h1 when the alert is the page's main heading, and passes axe", async () => {
    const { container } = render(
      <Alert tone="danger" heading="Remote unavailable" headingLevel={1}>
        Body copy.
      </Alert>,
    );
    expect(
      screen.getByRole('heading', { level: 1, name: 'Remote unavailable' }),
    ).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('falls back to an h3 for a level outside 1 to 4, which a JavaScript caller can pass', () => {
    render(
      <Alert heading="Remote unavailable" headingLevel={5 as never}>
        Body copy.
      </Alert>,
    );
    expect(
      screen.getByRole('heading', { level: 3, name: 'Remote unavailable' }),
    ).toBeInTheDocument();
  });

  it('has no dismiss control unless onDismiss is given', () => {
    render(<Info />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('calls onDismiss from a control named by dismissLabel', async () => {
    const onDismiss = vi.fn();
    render(<Info onDismiss={onDismiss} dismissLabel="Dismiss this notice" />);
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss this notice' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('names the dismiss control "Dismiss" when no label is given', () => {
    render(<Info onDismiss={() => {}} />);
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeInTheDocument();
  });

  it('carries the tone as a data attribute', () => {
    render(<Warning />);
    expect(screen.getByTestId('alert')).toHaveAttribute('data-tone', 'warning');
  });
});
