import Image from 'next/image';
export function TargetMark() { return <svg viewBox="0 0 40 40" width="40" height="40" aria-label="Hedef"><circle cx="20" cy="20" r="19" fill="#0E1D73"/><circle cx="20" cy="20" r="15" fill="#2140BA"/><circle cx="20" cy="20" r="10" fill="#C93226"/><circle cx="20" cy="20" r="5" fill="#EAB81E"/></svg> }
export function Brand({logo}:{logo:string|null}) {return <span className="brandmark">{logo ? <Image src={logo} alt="Gönok logosu" width={72} height={72} loading="eager" unoptimized /> : <TargetMark/>}</span>}
