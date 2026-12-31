import { NextResponse } from 'next/server';
// Stacks of Wealth (HR, clock and payroll) is its own site. It uses the same accounts as this portal.
export function GET() { return NextResponse.redirect('https://stacksofwealth.com/portal'); }
