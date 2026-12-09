import { redirect } from 'next/navigation';

// Old address: the review tools now live at /reviews.
export default function OldMentor() {
  redirect('/reviews');
}
