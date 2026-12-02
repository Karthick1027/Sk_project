import React from 'react';
import { Phone, Instagram, MapPin, Clock, MessageCircle, Check, Users } from 'lucide-react';
import PageHero from '../components/PageHero';
import { ContactBackdrop } from '../components/PageBackdrops';
import SectionHeading from '../components/SectionHeading';
import StudioMapBackdrop from '../components/StudioMapBackdrop';

const studioOwners = [
  { name: 'Srinithi A', roles: 'Founder | Professional Makeup Artist | Mentor' },
  { name: 'Karthikeyan N', roles: 'Co-Founder | Business Director' },
];

const Contact: React.FC = () => {
  const contactMethods = [
    {
      href: 'tel:+918668038093',
      icon: Phone,
      iconClass: 'bg-champagne/40 text-cocoa',
      title: 'Call the Studio',
      value: '+91 8668038093',
      note: 'Call for appointment availability',
      external: false
    },
    {
      href: 'https://instagram.com/srinithimakeupartist',
      icon: Instagram,
      iconClass: 'bg-blush/70 text-cocoa',
      title: 'Instagram',
      value: '@srinithimakeupartist',
      note: 'Daily beauty inspiration',
      external: true
    },
    {
      href: 'https://wa.me/918668038093',
      icon: MessageCircle,
      iconClass: 'bg-champagne/15 text-champagne',
      title: 'WhatsApp',
      value: '+91 8668038093',
      note: 'Quick responses & booking',
      external: true,
      featured: true
    }
  ];

  return (
    <div className="pt-20">
      <PageHero
        eyebrow="Get in Touch"
        backdrop={<ContactBackdrop />}
        padding="py-7 sm:pt-10 sm:pb-8"
        title="Let's Connect"
        subtitle="For appointments, studio visits or a quick question, find the best way to reach us below."
      />

      <div id="contact" className="scroll-mt-20 bg-ivory pt-6 pb-10 md:pt-8 md:pb-14">
        <div className="container mx-auto px-4 md:max-w-[90%]">
          <div className="max-w-6xl mx-auto">
            {/* Contact Information */}
            <div className="space-y-8">
              <div className="max-w-2xl mx-auto text-center">
                <p className="eyebrow mb-4">Reach Out</p>
                <h2 className="font-playfair text-3xl sm:text-4xl font-medium text-chocolate mb-6">Get in Touch</h2>
                <div className="ornament mx-auto mb-6" />
                <p className="font-inter text-ink text-base sm:text-lg leading-relaxed">
                  I'm here to make your beauty dreams come true. Whether you're planning your wedding,
                  preparing for a special event, or want to master makeup artistry, let's chat!
                </p>
              </div>

              {/* Contact Methods */}
              <div className="grid gap-3 lg:grid-cols-3 lg:gap-4">
                {contactMethods.map((method) => (
                  <a
                    key={method.title}
                    href={method.href}
                    {...(method.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                    className={`flex items-start gap-3 rounded-2xl border p-4 shadow-soft transition-[border-color,box-shadow,transform] duration-300 hover:border-mocha/70 hover:shadow-luxe focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cocoa focus-visible:ring-offset-2 focus-visible:ring-offset-ivory motion-safe:hover:-translate-y-0.5 motion-reduce:transition-none sm:gap-4 sm:p-5 ${
                      method.featured
                        ? 'border-chocolate bg-gradient-to-br from-chocolate to-cocoa text-ivory'
                        : 'border-sand bg-gradient-to-br from-ivory to-beige text-chocolate'
                    }`}
                  >
                    <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${method.iconClass}`}>
                      <method.icon aria-hidden="true" className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-playfair text-xl font-medium leading-tight sm:text-2xl">{method.title}</h3>
                      <p className="mt-1 break-words font-inter text-sm font-semibold sm:text-base">{method.value}</p>
                      <p className="mt-1.5 font-inter text-sm leading-snug opacity-80">{method.note}</p>
                    </div>
                  </a>
                ))}
              </div>

              {/* Business Hours and Studio Owners */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
              <div className="bg-beige border border-sand/70 rounded-2xl p-5 sm:p-7">
                <div className="flex items-center gap-3 mb-5">
                  <Clock className="w-5 h-5 text-cocoa" />
                  <h3 className="font-playfair text-2xl font-medium text-chocolate">Business Hours</h3>
                </div>
                <div className="divide-y divide-sand font-inter text-ink">
                  <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3 text-sm sm:text-base">
                    <span>Monday - Friday</span>
                    <span className="font-medium text-chocolate whitespace-nowrap">9:00 AM - 7:00 PM</span>
                  </div>
                  <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3 text-sm sm:text-base">
                    <span>Saturday</span>
                    <span className="font-medium text-chocolate whitespace-nowrap">9:00 AM - 4:00 PM</span>
                  </div>
                  <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-3 text-sm sm:text-base">
                    <span>Sunday</span>
                    <span className="font-medium text-chocolate whitespace-nowrap">By Appointment</span>
                  </div>
                </div>
              </div>
              <div className="bg-beige border border-sand/70 rounded-2xl p-5 sm:p-7">
                <div className="flex items-center gap-3 mb-5">
                  <Users className="w-5 h-5 shrink-0 text-cocoa" aria-hidden="true" />
                  <h3 className="font-playfair text-2xl font-medium text-chocolate">SK Bridal Studio Owners</h3>
                </div>
                <dl className="divide-y divide-sand font-inter">
                  {studioOwners.map(({ name, roles }) => (
                    <div key={name} className="py-3">
                      <dt className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 font-semibold text-chocolate">
                        <span>{name}</span>
                        <span className="rounded-full border border-champagne bg-ivory/70 px-2.5 py-0.5 text-xs font-medium leading-5 text-cocoa">
                          Entrepreneur
                        </span>
                      </dt>
                      <dd className="mt-1 text-sm leading-relaxed text-ink sm:text-base">{roles}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              </div>
            </div>

          </div>
        </div>
      </div>

      {/* Location Section */}
      <section className="relative isolate overflow-hidden py-10 md:py-16 bg-beige">
        <StudioMapBackdrop />
        <div className="container relative z-10 mx-auto px-4 md:max-w-[90%]">
          <SectionHeading
            eyebrow="Find Us"
            title="Visit My Studio"
            subtitle="Located in the Thiruninravur near Chennai, my studio provides a comfortable and professional environment for all your beauty needs."
            className="mb-8 md:mb-10"
          />

          <div className="grid gap-4 lg:grid-cols-2 lg:gap-8">
            <div className="flex flex-col gap-4">
              <div className="card flex items-start gap-3 p-4 sm:p-5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sand text-cocoa">
                  <MapPin className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="mb-1.5 font-inter text-xs font-semibold uppercase tracking-[0.25em] text-mocha">Studio Address</h3>
                  <p className="font-playfair text-lg leading-snug text-chocolate">
                    56, 11th Cross street,<br />
                    Prakash nagar, Thiruninravur<br />
                    Chennai, 602024
                  </p>
                </div>
              </div>

              <div className="card flex-1 p-4 sm:p-5">
                <h3 className="mb-3 font-playfair text-2xl font-medium text-chocolate">What to Expect</h3>
                <ul className="space-y-2 font-inter text-sm text-ink sm:text-base">
                  {[
                    'Professional lighting for perfect makeup application',
                    'High-end makeup products and tools',
                    'Comfortable seating and refreshments',
                    'Free parking available'
                  ].map((item) => (
                    <li key={item} className="flex items-center gap-3">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-champagne bg-beige">
                        <Check className="w-3.5 h-3.5 text-cocoa" />
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Embedded Google Map */}
            <div className="relative min-h-72 overflow-hidden rounded-2xl border-4 border-ivory shadow-luxe sm:min-h-96 lg:min-h-[22rem]">
              <iframe
                src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3885.477101878278!2d80.04585987484434!3d13.132277787198033!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3a528927b98383a9%3A0x3c986555f3a183ad!2sSrinithi%20Makeup%20Artist!5e0!3m2!1sen!2sin!4v1750842139765!5m2!1sen!2sin"
                allowFullScreen
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                title="SK Bridal Studio Location"
                className="absolute inset-0 h-full w-full border-0 grayscale-[30%] sepia-[15%]"
              ></iframe>

            </div>
          </div>
        </div>
      </section>

    </div>
  );
};

export default Contact;
