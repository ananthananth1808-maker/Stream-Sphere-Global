import React from 'react';

const Privacy = () => {
  return (
    <div className='min-h-screen bg-black text-white'>
      <div className='max-w-4xl mx-auto px-4 py-20'>
        <h1 className='text-4xl md:text-5xl font-bold text-center mb-4'>
          Privacy Policy
        </h1>
        <p className='text-center text-gray-400 mb-12'>
          Last updated: February 25, 2026
        </p>

        <div className='space-y-8 text-gray-300'>
          <section>
            <h2 className='text-2xl font-bold text-white mb-4'>1. Information We Collect</h2>
            <p className='mb-4'>
              Stream Sphere collects information you provide directly to us, such as when you create an account, 
              choose a subscription plan, or contact customer support. This includes:
            </p>
            <ul className='list-disc list-inside space-y-2 ml-4'>
              <li>Name and contact information</li>
              <li>Payment information</li>
              <li>Viewing history and preferences</li>
              <li>Device and usage information</li>
            </ul>
          </section>

          <section>
            <h2 className='text-2xl font-bold text-white mb-4'>2. How We Use Your Information</h2>
            <p className='mb-4'>
              We use the information we collect to:
            </p>
            <ul className='list-disc list-inside space-y-2 ml-4'>
              <li>Provide, maintain, and improve our services</li>
              <li>Process your payments and prevent fraud</li>
              <li>Personalize your viewing experience and recommendations</li>
              <li>Send you service updates and promotional communications</li>
              <li>Analyze usage patterns and improve our content library</li>
            </ul>
          </section>

          <section>
            <h2 className='text-2xl font-bold text-white mb-4'>3. AI and Machine Learning</h2>
            <p>
              Our AI recommendation system analyzes your viewing patterns to suggest content you might enjoy. 
              This processing happens securely and is designed to enhance your experience while respecting your privacy.
            </p>
          </section>

          <section>
            <h2 className='text-2xl font-bold text-white mb-4'>4. Information Sharing</h2>
            <p>
              We do not sell your personal information. We may share your information with:
            </p>
            <ul className='list-disc list-inside space-y-2 ml-4 mt-4'>
              <li>Service providers who assist in our operations</li>
              <li>Business partners for joint offerings</li>
              <li>Law enforcement when required by law</li>
            </ul>
          </section>

          <section>
            <h2 className='text-2xl font-bold text-white mb-4'>5. Data Security</h2>
            <p>
              We implement appropriate technical and organizational measures to protect your personal information 
              against unauthorized access, alteration, disclosure, or destruction.
            </p>
          </section>

          <section>
            <h2 className='text-2xl font-bold text-white mb-4'>6. Your Rights</h2>
            <p className='mb-4'>
              You have the right to:
            </p>
            <ul className='list-disc list-inside space-y-2 ml-4'>
              <li>Access and update your personal information</li>
              <li>Delete your account and data</li>
              <li>Opt-out of marketing communications</li>
              <li>Request a copy of your data</li>
            </ul>
          </section>

          <section>
            <h2 className='text-2xl font-bold text-white mb-4'>7. Contact Us</h2>
            <p>
              If you have questions about this Privacy Policy, please contact us at privacy@streamsphere.com
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};

export default Privacy;
