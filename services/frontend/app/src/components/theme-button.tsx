import { MoonIcon, SunIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toggleTheme, useTheme } from '@/lib/theme';

export function ThemeButton() {
  const dark = useTheme() === 'dark';
  return (
    <Button size="sm" variant="secondary" onClick={toggleTheme}>
      {dark ? <SunIcon aria-hidden /> : <MoonIcon aria-hidden />}
      {dark ? 'Light Mode' : 'Dark Mode'}
    </Button>
  );
}
