/**
 * WooNinjas QA Connector - Admin Scripts
 */
(function ($) {
    'use strict';

    /**
     * Initialize toggle for field descriptions
     */
    function wnqaInitDescriptionToggle() {
        $('.wn-qst-mrk label svg, .wn-qst-mrk label i').on('click', function (e) {
            e.preventDefault();
            $(this).parent().siblings('p').fadeToggle(200);
        });
    }

    /**
     * Initialize copy buttons for shortcodes and tokens
     */
    function wnqaInitCopyButtons() {
        var copyButtons = document.querySelectorAll('[data-copytarget]');
        copyButtons.forEach(function (button) {
            button.addEventListener('click', function () {
                var targetSelector = this.getAttribute('data-copytarget');
                var target = document.querySelector(targetSelector);

                if (target) {
                    var range = document.createRange();
                    range.selectNode(target);
                    window.getSelection().removeAllRanges();
                    window.getSelection().addRange(range);

                    try {
                        document.execCommand('copy');
                        alert('Copied!');
                    } catch (err) {
                        console.error('Failed to copy:', err);
                        alert('Failed to copy. Please use Ctrl/Cmd+C to copy.');
                    }

                    window.getSelection().removeAllRanges();
                }
            });
        });
    }

    $(document).ready(function () {
        wnqaInitDescriptionToggle();
        wnqaInitCopyButtons();
    });

})(jQuery);
