import { BrandLogo } from './BrandLogo';

export function Footer() {
  return (
    <footer className="mt-8 bg-[#2E3E50] text-white">
      <div className="max-w-[1440px] mx-auto px-4 py-5 text-center space-y-2.5">
        <div className="flex justify-center">
          <BrandLogo size="footer" />
        </div>

        <p className="text-[13px] sm:text-[14px] font-semibold text-white tracking-wide">
          © 2022 - 2027 Www.Tvboss24.com. All Rights Reserved.
        </p>
      </div>
    </footer>
  );
}
