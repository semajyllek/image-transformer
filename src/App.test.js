import { render, screen } from '@testing-library/react';
import App from './App';

test('renders the app heading and upload control', () => {
  render(<App />);
  expect(screen.getByRole('heading', { name: /image transformer/i })).toBeInTheDocument();
  expect(screen.getByText(/select target image/i)).toBeInTheDocument();
});

test('effects toggle is present', () => {
  render(<App />);
  expect(screen.getByRole('button', { name: /FX:/ })).toBeInTheDocument();
});
