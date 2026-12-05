/** The soft light-blue gradient at the top of the screens before the app (sign-in, sign-up, password, onboarding),
 *  the same blue as the public pages, fading into white. The parent needs `relative isolate`. */
export default function AuthGradient() {
  return <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[560px] -z-10"
    style={{ background: 'linear-gradient(180deg, #d4e6fc 0%, #e4effd 30%, #f3f8ff 60%, #ffffff 100%)' }} />
}
