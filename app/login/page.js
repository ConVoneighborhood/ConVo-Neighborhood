import LoginForm from './LoginForm';
export default async function Page({ searchParams }) {
  const sp = await searchParams;
  return <LoginForm next={sp?.next || '/dashboard'} message={sp?.message} type={sp?.type || ''} provider={sp?.provider || ''} />;
}
