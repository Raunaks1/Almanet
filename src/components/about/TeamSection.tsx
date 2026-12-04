import { motion } from 'motion/react';
import { Globe } from 'lucide-react';
import styles from './TeamSection.module.css';

interface TeamMember {
  name: string;
  role: string;
  image: string;
}

const teamData: TeamMember[] = [
  {
    name: 'Raunak Shaikh',
    role: 'Software Engineer',
    image: '/assets/team/team-yellow-boy.png',
  },
  {
    name: 'Bhavya Patel',
    role: 'Full Stack Developer',
    image: '/assets/team/team-curly-glasses.png',
  },
  {
    name: 'Aarav Sharma',
    role: 'UI/UX Designer',
    image: '/assets/team/team-stripped-shirt.png',
  },
  {
    name: 'Sneha Desai',
    role: 'Product Manager',
    image: '/assets/team/team-long-hair.png',
  },
];

interface SocialLinkProps {
  href: string;
  label: string;
  icon: React.ReactNode;
}

const SocialLink: React.FC<SocialLinkProps> = ({ href, label, icon }) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    className={styles.socialLink}
  >
    {icon}
    <span className={styles.socialLabel}>{label}</span>
  </a>
)

export const TeamSection: React.FC = () => {
  return (
    <section className={styles.section}>
      <div className={styles.container}>
        <div className={styles.header}>
          <span className={styles.pill}>Team</span>
          <h2 className={styles.title}>Our Team</h2>
        </div>

        <div className={styles.grid}>
          {teamData.map((member, index) => (
            <motion.div
              key={member.name}
              className={styles.card}
              initial={{ y: 40, opacity: 0 }}
              whileInView={{ y: 0, opacity: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8, delay: index * 0.1, ease: [0.22, 1, 0.36, 1] }}
            >
              <ImgWrapper image={member.image} />
              <div className={styles.info}>
                <h3 className={styles.name}>{member.name}</h3>
                <p className={styles.role}>{member.role}</p>
              </div>
              <Socials />
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

const ImgWrapper: React.FC<{ image: string }> = ({ image }) => (
  <div className={styles.imgWrapper}>
    <img src={image} alt={""} className={styles.img} />
  </div>
);

const Socials: React.FC = () => (
  <div className={styles.socials}>
    <SocialLink
      href="#"
      label="Website"
      icon={<Globe className={styles.socialIcon} />}
    />
    <SocialLink
      href="https://linkedin.com/in/almanet"
      label="LinkedIn"
      icon={<Globe className={styles.socialIcon} />}
    />
  </div>
);
