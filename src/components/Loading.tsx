import { Brand } from "./Brand";
import styles from "./Loading.module.css";

export function Splash({ logo }: { logo: string | null }) {
  return (
    <div className={styles.splash} aria-hidden="true">
      <div className={styles.emblem}><Brand logo={logo} /></div>
      <strong>GÖNOK</strong>
      <span>OKÇULUK KULÜBÜ</span>
      <div className={styles.track} />
    </div>
  );
}

const labels = {
  entry: "Aktif hafta",
  scores: "Haftalık puanlar",
  students: "Öğrenci listesi",
  detail: "Öğrenci profili",
  settings: "Ayarlar",
  report: "Haftalık sonuçlar",
};

function Rows({ count = 5 }: { count?: number }) {
  return <div className={styles.rows}>
    {Array.from({length:count}, (_,i) => (
      <div key={i}><i /><i /><i /><i /></div>
    ))}
  </div>;
}

export function Skeleton({ page }: { page: keyof typeof labels }) {
  return (
    <div role="status" aria-label={labels[page] + " hazırlanıyor"}
      className={`${styles.skeleton} ${page==="settings" ? styles.narrow : ""}`}>
      <div aria-hidden="true">
        {page!=="scores" && <div className={styles.title}><i/><i/></div>}
        {(page==="entry" || page==="students" || page==="report") &&
          <div className={styles.controls}><i/><i/><i/></div>}
        {(page==="entry" || page==="scores" || page==="detail") &&
          <div className={`stats ${styles.stats}`}>
            {Array.from({length:page==="detail"?2:4},(_,i)=><div key={i}><i/><i/></div>)}
          </div>}
        {page==="settings" ? (
          <div className="panel padded">
            <div className={styles.fields}>{[1,2,3,4].map(n=><div key={n}><i/><i/></div>)}</div>
            <Rows count={4}/><i className={styles.save}/>
          </div>
        ) : page==="report" ? (
          <div className={`panel ${styles.poster}`}>
            <i/><div><Rows/><Rows/></div>
          </div>
        ) : page==="detail" ? (
          <><div className="panel padded"><Rows count={2}/></div>
          <div className="panel padded"><i className={styles.plot}/></div></>
        ) : (
          <>
            <div className={styles.filters}><i/><i/></div>
            <div className="panel"><Rows count={6}/></div>
          </>
        )}
      </div>
    </div>
  );
}
